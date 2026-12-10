// How far a component's preview may be from 21st.dev's own preview (docs/preview-fidelity-plan.md, Phase 1; SPEC §21).
// PIVOT can't promise the two look alike: 21st renders in its own sandbox, and PIVOT's preview has no network. So each
// build of a component is checked right after it is built, on this machine or on the cloud builder (the same code,
// bundled into builder/build.mjs), and the signals are kept on its preview state:
//
// - in the code and the page: classes in class strings that produced no CSS, and CSS variables nothing defines;
// - in Chromium, light theme: errors the page threw, requests the no-network rule refused, and a page that rendered
//   almost nothing;
// - a similarity score against 21st's preview image, when it can be read. It explains; it never decides on its own.
//
// Any signal makes the verdict `check`. No sharp here: the cloud builder doesn't install it, so pictures are compared
// on a canvas in the same browser.
import path from "node:path";
import { READY_LISTENER, SETTLE, SETTLE_MAX_MS, SETTLE_QUIET_MS } from "./record-page";
import type { FidelityReport, FidelitySignals } from "./types";

export const FIDELITY_LIMITS = { errors: 5, errorChars: 200, classes: 20, vars: 20, hosts: 10 } as const;

/** A frame size when there is no 21st image to match. */
export const DEFAULT_FRAME = { width: 1280, height: 800 } as const;
/** Content under this share of the frame counts as an empty render. */
export const EMPTY_SHARE = 0.05;

const SCRIPT = /\.(?:tsx|ts|jsx|js|mjs|cjs)$/;
// a string literal in source: "…", '…' or `…` (on one line, except a template)
const STRING = /"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g;
// what can be a class: lowercase, a variant or arbitrary-value bracket, an important mark, a negative value
const CLASSY = /^!?-?(?:[a-z@*]|\[|\()[^\s]*$/;
// classes that mark an element for others and make no CSS of their own
const MARKERS = new Set(["group", "peer", "dark", "light", "not-prose"]);
// Tailwind's utility families, by root (`bg` covers `bg-muted`, `bg-[#fff]`); a class outside them is the component's own
// name for an element (`edge-tile`) and isn't reported when it has no CSS
const ROOTS = (
  "bg text border rounded p px py pt pr pb pl ps pe m mx my mt mr mb ml ms me w h size min-w min-h max-w max-h flex " +
  "grid gap space col row items justify content self place order grow shrink basis font leading tracking line-clamp " +
  "shadow ring outline opacity z inset top right bottom left start end translate rotate scale skew origin transition " +
  "duration delay ease animate overflow object aspect fill stroke divide from via to decoration underline cursor select " +
  "pointer-events backdrop blur brightness contrast grayscale saturate drop-shadow mask columns break box whitespace " +
  "list accent caret scroll snap touch will-change appearance resize perspective transform filter mix-blend bg-blend " +
  "indent align sr hyphens wrap float clear isolation auto-cols auto-rows grid-cols grid-rows field-sizing"
).split(" ");
const STANDALONE = new Set(
  (
    "block inline inline-block inline-flex inline-grid hidden contents table flow-root static fixed absolute relative " +
    "sticky visible invisible collapse truncate italic not-italic underline overline line-through no-underline uppercase " +
    "lowercase capitalize normal-case antialiased subpixel-antialiased sr-only not-sr-only isolate container grow shrink"
  ).split(" "),
);

/** The class's utility, without its variants (`hover:`, `data-[state=open]:`), important mark or minus sign. */
function utilityOf(token: string) {
  let depth = 0;
  let cut = 0;
  for (let i = 0; i < token.length; i++) {
    const c = token[i];
    if (c === "[" || c === "(") depth++;
    else if (c === "]" || c === ")") depth = Math.max(0, depth - 1);
    else if (c === ":" && depth === 0) cut = i + 1;
  }
  return token.slice(cut).replace(/^!|!$/g, "").replace(/^-/, "");
}

/** Whether `token` is one of Tailwind's utilities (an arbitrary property like `[mask-image:…]` counts). */
export function isUtility(token: string) {
  const u = utilityOf(token).split("/")[0];
  if (u.startsWith("[")) return true;
  return STANDALONE.has(u) || ROOTS.some((r) => u === r || u.startsWith(r + "-"));
}

/** The selector Tailwind (or any stylesheet) writes for class `token`: `.hover\:bg-x`, `.grid-cols-\[1fr\]`. */
export function classSelector(token: string) {
  return "." + token.replace(/[^\w-]/g, (c) => "\\" + c);
}

/**
 * The page's CSS: its `<style>` blocks, and the strings in its scripts that hold CSS (a component that injects its own
 * stylesheet). The rest of the script isn't read, so `e.page` in the bundle is never taken for a `.page` selector.
 */
export function cssOf(html: string) {
  const parts: string[] = [];
  for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) parts.push(m[1]);
  for (const m of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi))
    for (const s of m[1].matchAll(STRING)) {
      const t = s[1] ?? s[2] ?? s[3] ?? "";
      if (t.includes("{") && t.includes("}") && t.includes(":")) parts.push(t);
    }
  return parts.join("\n");
}

/** Whether `css` has a rule for this exact class (`.flex` doesn't count as `.flex-col`). */
function hasSelector(css: string, selector: string) {
  for (let i = css.indexOf(selector); i >= 0; i = css.indexOf(selector, i + 1)) {
    const next = css[i + selector.length];
    if (next === undefined || !/[\w\\-]/.test(next)) return true;
  }
  return false;
}

/**
 * The classes in the code's class strings that the built page has no CSS for. A string counts as a class string when
 * at least two of its words, and at least half, have CSS; one-word strings are skipped, since they can't be told from
 * other text. Dynamic parts of a template (`${…}`) are left out, and so are the component's own names for elements
 * (only Tailwind utilities are reported).
 */
export function unstyledClasses(files: { path: string; code: string }[], html: string): string[] {
  const css = cssOf(html);
  const out = new Set<string>();
  const styled = (t: string) => MARKERS.has(t.split("/")[0]) || hasSelector(css, classSelector(t));
  for (const f of files) {
    if (!SCRIPT.test(f.path)) continue;
    for (const m of f.code.matchAll(STRING)) {
      const text = (m[1] ?? m[2] ?? m[3] ?? "").replace(/\$\{[^}]*\}/g, " ");
      const words = [...new Set(text.split(/\s+/).filter((t) => t && CLASSY.test(t) && !/[-:]$/.test(t)))];
      if (words.length < 2) continue;
      const missing = words.filter((t) => !styled(t));
      const found = words.length - missing.length;
      if (found < 2 || found / words.length < 0.5) continue;
      for (const t of missing) if (isUtility(t)) out.add(t);
    }
  }
  return [...out].slice(0, FIDELITY_LIMITS.classes);
}

// var(--x) with no fallback, and v4's shorthand bg-(--x) / bg-(color:--x)
const VAR_USE = /var\(\s*(--[\w-]+)\s*\)|-\((?:[\w-]+:)?(--[\w-]+)\)/g;
// a definition: in CSS (`--x: …`), a style object (`"--x": …`, `['--x']: …`), a class (`[--x:…]`), setProperty, or
// the name alone as a string (`"--anchor-width"`), which is how a library keeps the variables it sets at run time
const VAR_DEF = /(?:^|[\s{;,(["'`])(--[\w-]+)["'`\]]?\s*:|setProperty\(\s*["'`](--[\w-]+)|["'`](--[\w-]+)["'`]/g;

/** CSS variables the code reads with no fallback that neither the code nor the built page defines. */
export function undefinedVars(files: { path: string; code: string }[], html: string): string[] {
  const defined = new Set<string>();
  for (const text of [html, ...files.map((f) => f.code)])
    for (const m of text.matchAll(VAR_DEF)) defined.add(m[1] ?? m[2] ?? m[3]);
  const out = new Set<string>();
  for (const f of files)
    for (const m of f.code.matchAll(VAR_USE)) {
      const v = m[1] ?? m[2];
      if (!v.startsWith("--tw-") && !defined.has(v)) out.add(v);
    }
  return [...out].slice(0, FIDELITY_LIMITS.vars);
}

/** What Chromium saw (`checkPage`). */
export interface PageCheck {
  errors: string[];
  blocked: { host: string; count: number }[];
  empty: boolean;
  score?: number;
  reference?: { width: number; height: number };
  note?: string;
  /** PIVOT's screenshot of the page as checked (PNG), kept so the agent and the owner can compare it with 21st's. */
  shot?: Buffer;
}

// runs in a blank page: the natural size of an image
const SIZE_OF = `(src) => new Promise((ok, no) => {
  const i = new Image();
  i.onload = () => ok({ width: i.naturalWidth, height: i.naturalHeight });
  i.onerror = () => no(new Error("unreadable image"));
  i.src = src;
})`;

// runs in a blank page: trims each picture to its content (everything that differs from its background), checks how
// much of the frame the screenshot's content covers, and compares small grey thumbnails of the two (SSIM)
const COMPARE = `async ({ shot, ref, emptyShare }) => {
  const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("unreadable image")); i.src = src; });
  const read = (img) => {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0);
    return { c, d: g.getImageData(0, 0, c.width, c.height).data };
  };
  // a thin frame along the edges (21st draws a dashed one on some pictures) is left out: the scan starts 1% in, and
  // the background is the colour found there
  const box = ({ c, d }) => {
    const w = c.width, h = c.height, m = Math.round(Math.min(w, h) * 0.01) + 2;
    const b = (m * w + m) * 4;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = m; y < h - m; y += 2) for (let x = m; x < w - m; x += 2) {
      const i = (y * w + x) * 4;
      if (Math.max(Math.abs(d[i] - d[b]), Math.abs(d[i + 1] - d[b + 1]), Math.abs(d[i + 2] - d[b + 2])) > 18) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  };
  const thumb = (p, b) => {
    const t = document.createElement("canvas"); t.width = 96; t.height = 72;
    const g = t.getContext("2d");
    g.drawImage(p.c, b.x, b.y, b.w, b.h, 0, 0, 96, 72);
    const d = g.getImageData(0, 0, 96, 72).data, out = new Float64Array(96 * 72);
    for (let i = 0; i < out.length; i++) out[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    return out;
  };
  const ssim = (a, b) => {
    const n = a.length; let ma = 0, mb = 0;
    for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
    ma /= n; mb /= n;
    let va = 0, vb = 0, cov = 0;
    for (let i = 0; i < n; i++) { va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; cov += (a[i] - ma) * (b[i] - mb); }
    va /= n; vb /= n; cov /= n;
    const c1 = (0.01 * 255) ** 2, c2 = (0.03 * 255) ** 2;
    return ((2 * ma * mb + c1) * (2 * cov + c2)) / ((ma * ma + mb * mb + c1) * (va + vb + c2));
  };
  const s = read(await load(shot));
  const sb = box(s);
  const empty = !sb || (sb.w * sb.h) / (s.c.width * s.c.height) < emptyShare;
  if (!ref || !sb) return { empty };
  const r = read(await load(ref));
  const rb = box(r);
  if (!rb) return { empty };
  return { empty, score: Math.max(0, ssim(thumb(s, sb), thumb(r, rb))) };
}`;

/** The MIME type of an image by its first bytes (21st's previews are WebP; PNG and JPEG too). */
export function imageType(b: Buffer) {
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP")
    return "image/webp";
  if (b[0] === 0x89 && b[1] === 0x50) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  return null;
}

/**
 * Opens the built page in Chromium, light theme, offline (only file, data and blob URLs load), at the size of 21st's
 * preview image when there is one (device scale 2 for an image over 1400 px wide, as 21st takes them), else 1280×800.
 * Waits until the page is ready and has settled, as PIVOT's pictures do (record-page.ts).
 */
export async function checkPage(
  htmlFile: string,
  opts: { reference?: Buffer; channel?: string } = {},
): Promise<PageCheck> {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch(opts.channel ? { channel: opts.channel } : {});
  try {
    const blank = await browser.newPage();
    const type = opts.reference && imageType(opts.reference);
    const refUrl = type ? `data:${type};base64,${opts.reference!.toString("base64")}` : null;
    let note: string | undefined;
    let reference: { width: number; height: number } | undefined;
    if (opts.reference && !refUrl) note = "21st's preview image isn't a WebP, PNG or JPEG.";
    if (refUrl)
      reference = await blank.evaluate(`(${SIZE_OF})(${JSON.stringify(refUrl)})`).then(
        (r) => r as { width: number; height: number },
        () => {
          note = "21st's preview image couldn't be read.";
          return undefined;
        },
      );
    const dpr = reference && reference.width > 1400 ? 2 : 1;
    const viewport = reference
      ? { width: Math.round(reference.width / dpr), height: Math.round(reference.height / dpr) }
      : DEFAULT_FRAME;
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr, colorScheme: "light" });
    const blocked = new Map<string, number>();
    await ctx.route("**/*", (r) => {
      const url = r.request().url();
      if (/^(file|data|blob):/.test(url)) return r.continue();
      let host = "";
      try {
        host = new URL(url).host;
      } catch {
        /* not a URL */
      }
      host ||= url.slice(0, 60);
      blocked.set(host, (blocked.get(host) ?? 0) + 1);
      return r.abort("blockedbyclient");
    });
    await ctx.addInitScript(READY_LISTENER);
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      // a refused request is counted in `blocked`, not here
      if (m.type() === "error" && !/^Failed to load resource/.test(m.text())) errors.push(m.text());
    });
    await page.goto(`file://${path.resolve(htmlFile)}?theme=light`, { waitUntil: "load", timeout: 30_000 });
    await page.waitForFunction("window.__pivotReady === true", null, { timeout: 15_000 }).catch(() => {});
    await page.evaluate(`(${SETTLE})([${SETTLE_QUIET_MS}, ${SETTLE_MAX_MS}])`).catch(() => {});
    const shot = await page.screenshot({ type: "png" });
    await ctx.close();
    const args = { shot: `data:image/png;base64,${shot.toString("base64")}`, ref: reference ? refUrl : null };
    const measured = (await blank.evaluate(
      `(${COMPARE})(${JSON.stringify({ ...args, emptyShare: EMPTY_SHARE })})`,
    )) as {
      empty: boolean;
      score?: number;
    };
    if (reference && measured.score === undefined) note ??= "Nothing to compare: one of the two pictures is blank.";
    return {
      errors: errors.slice(0, FIDELITY_LIMITS.errors).map((e) => e.slice(0, FIDELITY_LIMITS.errorChars)),
      blocked: [...blocked]
        .map(([host, count]) => ({ host, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, FIDELITY_LIMITS.hosts),
      empty: measured.empty,
      ...(measured.score !== undefined ? { score: Math.round(measured.score * 1000) / 1000 } : {}),
      ...(reference ? { reference } : {}),
      ...(note ? { note } : {}),
      shot,
    };
  } finally {
    await browser.close();
  }
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The reasons behind a `check`, in plain words. */
export function fidelityReasons(s: FidelitySignals): string[] {
  const out: string[] = [];
  if (s.errors.length) out.push(`The page threw ${plural(s.errors.length, "error")}: ${s.errors[0]}`);
  if (s.blocked.length) {
    const n = s.blocked.reduce((a, b) => a + b.count, 0);
    out.push(
      `${plural(n, "request")} refused, since the preview has no network: ${s.blocked.map((b) => `${b.host} (${b.count})`).join(", ")}.`,
    );
  }
  if (s.unstyled.length)
    out.push(`${plural(s.unstyled.length, "class", "classes")} produced no CSS: ${s.unstyled.join(", ")}.`);
  if (s.undefinedVars.length)
    out.push(
      `${plural(s.undefinedVars.length, "CSS variable")} used but never defined: ${s.undefinedVars.join(", ")}.`,
    );
  if (s.empty) out.push("The preview rendered almost nothing.");
  return out;
}

/** A check's report, with PIVOT's screenshot of the page when Chromium took one. */
export interface FidelityResult {
  report: FidelityReport;
  shot?: Buffer;
}

/** PIVOT keeps a check's screenshot up to this size. */
export const MAX_CHECK_SHOT_BYTES = 8 * 1024 * 1024;

/**
 * The fidelity report of a component's built page: the code-and-page signals, and what Chromium saw. When the page
 * can't be opened, the verdict is `unknown` unless a code-and-page signal already makes it `check`.
 */
export async function fidelityOf(
  files: { path: string; code: string }[],
  html: string,
  htmlFile: string,
  opts: { reference?: Buffer; referenceNote?: string; channel?: string; page?: typeof checkPage } = {},
): Promise<FidelityResult> {
  const unstyled = unstyledClasses(files, html);
  const vars = undefinedVars(files, html);
  let seen: PageCheck | null = null;
  let note = opts.referenceNote;
  try {
    seen = await (opts.page ?? checkPage)(htmlFile, { reference: opts.reference, channel: opts.channel });
    note = seen.note ?? note;
  } catch (err) {
    note = `The page couldn't be opened to check it: ${(err instanceof Error ? err.message : String(err)).slice(0, 200)}`;
  }
  const signals: FidelitySignals = {
    errors: seen?.errors ?? [],
    blocked: seen?.blocked ?? [],
    unstyled,
    undefinedVars: vars,
    empty: seen?.empty ?? false,
  };
  const reasons = fidelityReasons(signals);
  const report: FidelityReport = {
    verdict: reasons.length ? "check" : seen ? "clean" : "unknown",
    reasons,
    signals,
    ...(seen?.score !== undefined ? { score: seen.score } : {}),
    ...(seen?.reference ? { reference: seen.reference } : {}),
    ...(note ? { note } : {}),
    checkedAt: new Date().toISOString(),
  };
  const shot = seen?.shot && seen.shot.byteLength <= MAX_CHECK_SHOT_BYTES ? seen.shot : undefined;
  return { report, ...(shot ? { shot } : {}) };
}

/** 21st's preview images live on this host only (the component schema allows nothing else). */
export const REFERENCE_HOST = "cdn.21st.dev";
export const MAX_REFERENCE_BYTES = 6 * 1024 * 1024;

/** Whether `url` is a 21st preview image PIVOT may fetch. */
export function isReferenceUrl(url: string | undefined): url is string {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === REFERENCE_HOST;
  } catch {
    return false;
  }
}
