import type { Page } from "playwright";
import type { PageStyle, PageStyleFont } from "./types";

/**
 * A reference's style (docs/design-quality-plan.md Phase 3): the fonts, colours, radii and surfaces a captured page
 * really uses, read in the capture's own browser right after the first screen is pictured. The brief quotes these
 * values instead of guessing them from pixels. Read only: the page is never changed, and a page that can't be read
 * leaves the reference without a style.
 */

/** What the page reports; checked and trimmed by `normalisePageStyle` before it is stored. */
interface RawFont {
  stack: string;
  size: number;
  weight: number;
  lineHeight: number;
}
interface RawStyle {
  loaded: string[];
  heading: RawFont | null;
  body: RawFont | null;
  ui: RawFont | null;
  sizes: [number, number][];
  background: string;
  textColors: [string, number][];
  fills: [string, number][];
  radii: [number, number][];
  surfaces: { shadow: number; border: number; both: number; cards: number };
  sectionPadding: [number, number][];
}

/** Runs in the page. Samples at most 4,000 visible elements; returns plain data only. */
export const PAGE_STYLE_SCRIPT = `(() => {
  const els = [...document.querySelectorAll("body *")].slice(0, 4000);
  const H = innerHeight;
  const visible = (el, s) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) > 0.05;
  };
  const ownText = (el) => {
    let n = 0;
    for (const c of el.childNodes) if (c.nodeType === 3) n += c.textContent.trim().length;
    return n;
  };
  const font = (el) => {
    if (!el) return null;
    const s = getComputedStyle(el);
    const size = parseFloat(s.fontSize) || 0;
    const lh = s.lineHeight === "normal" ? 0 : parseFloat(s.lineHeight) || 0;
    return { stack: s.fontFamily, size, weight: Number(s.fontWeight) || 400, lineHeight: lh };
  };
  const firstVisible = (sel) => [...document.querySelectorAll(sel)].find((el) => visible(el, getComputedStyle(el)));
  const biggest = (sel) => {
    let best = null, size = 0;
    for (const el of document.querySelectorAll(sel)) {
      const s = getComputedStyle(el);
      if (!visible(el, s) || !el.textContent.trim()) continue;
      const v = parseFloat(s.fontSize) || 0;
      if (v > size) { size = v; best = el; }
    }
    return best;
  };
  // the body font is the one carrying the most text
  const byStack = new Map();
  const sizes = new Map();
  const textColors = new Map();
  const fills = new Map();
  const radii = new Map();
  const surfaces = { shadow: 0, border: 0, both: 0, cards: 0 };
  const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
  const paintedBg = (el) => {
    const c = getComputedStyle(el).backgroundColor;
    return c && c !== "transparent" && !/rgba\\(.*,\\s*0\\)$/.test(c);
  };
  // a fill on the first screen hidden under another painted layer about its size (a white wrapper under a dark frame)
  const covered = (el, r) => {
    const t = Math.max(0, r.top), b = Math.min(H, r.bottom), l = Math.max(0, r.left), w = Math.min(innerWidth, r.right) - l;
    if (b <= t || w <= 0) return false;
    const over = document.elementsFromPoint(l + w / 2, (t + b) / 2).find(paintedBg);
    if (!over || over === el) return false;
    const o = over.getBoundingClientRect();
    const ow = Math.max(0, Math.min(o.right, l + w) - Math.max(o.left, l)), oh = Math.max(0, Math.min(o.bottom, b) - Math.max(o.top, t));
    return ow * oh >= 0.9 * w * (b - t);
  };
  for (const el of els) {
    const s = getComputedStyle(el);
    if (!visible(el, s)) continue;
    const r = el.getBoundingClientRect();
    const t = ownText(el);
    if (t) {
      add(byStack, s.fontFamily, t);
      add(sizes, Math.round(parseFloat(s.fontSize) || 0), t);
      add(textColors, s.color, t);
    }
    // area on the first three screens only, so a long footer doesn't outweigh the page
    const top = Math.max(0, r.top + scrollY), bottom = Math.min(H * 3, r.bottom + scrollY);
    const area = Math.max(0, bottom - top) * Math.min(r.width, innerWidth);
    const bg = s.backgroundColor;
    const filled = bg && !/rgba\\(.*,\\s*0\\)$/.test(bg) && bg !== "transparent";
    if (filled && area > 0 && !covered(el, r)) add(fills, bg, area);
    const bordered = parseFloat(s.borderTopWidth) > 0 && !/rgba\\(.*,\\s*0\\)$/.test(s.borderTopColor);
    const rad = parseFloat(s.borderTopLeftRadius) || 0;
    if ((filled || bordered) && rad > 0 && r.width >= 24 && r.height >= 16) add(radii, rad >= Math.min(r.width, r.height) / 2 - 1 ? -1 : Math.round(rad), 1);
    if (r.width >= 160 && r.height >= 100 && r.width < innerWidth * 0.95) {
      const shadow = s.boxShadow && s.boxShadow !== "none";
      if (shadow || bordered || filled) surfaces.cards++;
      if (shadow && bordered) surfaces.both++;
      else if (shadow) surfaces.shadow++;
      else if (bordered) surfaces.border++;
    }
  }
  let bodyStack = "", most = 0;
  for (const [k, v] of byStack) if (v > most) { most = v; bodyStack = k; }
  const bodyEl = [...document.querySelectorAll("p, li, span, div")].find((el) => {
    const s = getComputedStyle(el);
    return s.fontFamily === bodyStack && ownText(el) > 20 && visible(el, s);
  });
  // the page's own background: what is painted at the first screen's edges (a wrapper often covers a white body),
  // the colour most points agree on; else the first painted one from body up
  const painted = (c) => c && c !== "transparent" && !/rgba\\(.*,\\s*0\\)$/.test(c);
  const seen = new Map();
  for (const [x, y] of [[8, H * 0.3], [8, H * 0.6], [8, H * 0.9], [innerWidth - 8, H * 0.3], [innerWidth - 8, H * 0.6], [innerWidth - 8, H * 0.9], [innerWidth / 2, H - 8]]) {
    const top = document.elementsFromPoint(x, y).find((el) => painted(getComputedStyle(el).backgroundColor));
    if (top) add(seen, getComputedStyle(top).backgroundColor, 1);
  }
  let background = "", votes = 0;
  for (const [k, v] of seen) if (v > votes) { votes = v; background = k; }
  if (!background) for (const el of [document.body, document.documentElement]) {
    if (el && painted(getComputedStyle(el).backgroundColor)) { background = getComputedStyle(el).backgroundColor; break; }
  }
  const sectionPadding = new Map();
  for (const el of document.querySelectorAll("section, header, footer, main > div, [class*=section]")) {
    const s = getComputedStyle(el);
    if (!visible(el, s)) continue;
    const p = Math.round(parseFloat(s.paddingTop) || 0);
    if (p >= 16) add(sectionPadding, p, 1);
  }
  const loaded = [];
  if (document.fonts) for (const f of document.fonts) if (f.status === "loaded") loaded.push(f.family);
  return {
    loaded,
    heading: font(biggest("h1, h2, h3")),
    body: font(bodyEl || document.body),
    ui: font(firstVisible("button, [role=button], a[class*=btn], a[class*=button]")),
    sizes: [...sizes],
    background,
    textColors: [...textColors],
    fills: [...fills],
    radii: [...radii],
    surfaces,
    sectionPadding: [...sectionPadding],
  };
})()`;

const GENERIC = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-sans-serif",
  "ui-serif",
  "ui-monospace",
  "ui-rounded",
  "math",
  "emoji",
  "fangsong",
  "-apple-system",
  "blinkmacsystemfont",
]);

const unquote = (f: string) => f.trim().replace(/^["']|["']$/g, "");
const num = (v: unknown, max: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v * 10) / 10, max) : 0;
const text = (v: unknown, max = 120) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** "rgb(11, 11, 15)" or "rgba(…, 1)" → "#0b0b0f"; null for a transparent or unreadable colour. */
export function toHex(css: string): string | null {
  const m = /^rgba?\(\s*(\d+(?:\.\d+)?)[ ,]+(\d+(?:\.\d+)?)[ ,]+(\d+(?:\.\d+)?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(
    css.trim(),
  );
  if (!m) return /^#[0-9a-f]{6}$/i.test(css.trim()) ? css.trim().toLowerCase() : null;
  const alpha = m[4] === undefined ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
  if (!(alpha >= 0.5)) return null;
  return `#${[m[1], m[2], m[3]]
    .map((c) =>
      Math.min(255, Math.round(Number(c)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const distance = (a: string, b: string) => {
  const [x, y] = [rgb(a), rgb(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};

/** Colours weighted by use, merged when they are near each other (a hover tint, an anti-aliased edge). */
function rankColours(pairs: unknown, exclude: string[], max: number): string[] {
  const merged: { hex: string; weight: number }[] = [];
  for (const p of Array.isArray(pairs) ? pairs : []) {
    if (!Array.isArray(p) || typeof p[0] !== "string" || typeof p[1] !== "number" || !(p[1] > 0)) continue;
    const hex = toHex(p[0]);
    if (!hex || exclude.some((e) => distance(e, hex) < 16)) continue;
    const near = merged.find((m) => distance(m.hex, hex) < 16);
    if (near) near.weight += p[1];
    else merged.push({ hex, weight: p[1] });
  }
  return merged
    .sort((a, b) => b.weight - a.weight)
    .slice(0, max)
    .map((m) => m.hex);
}

function topNumbers(pairs: unknown, max: number, min = 0): number[] {
  return (Array.isArray(pairs) ? pairs : [])
    .filter(
      (p): p is [number, number] =>
        Array.isArray(p) && typeof p[0] === "number" && typeof p[1] === "number" && p[1] > 0 && p[0] >= min,
    )
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map((p) => p[0]);
}

/** The first family of a stack that the page loaded as a web font, else its first named family (a system font). */
function fontOf(raw: unknown, loaded: Set<string>): PageStyleFont | null {
  const f = raw as Partial<RawFont> | null;
  if (!f || typeof f.stack !== "string") return null;
  const families = f.stack.split(",").map(unquote).filter(Boolean);
  const web = families.find((x) => loaded.has(x.toLowerCase()));
  const named = web ?? families.find((x) => !GENERIC.has(x.toLowerCase())) ?? families[0];
  if (!named) return null;
  return {
    family: text(named, 80),
    webFont: !!web,
    size: num(f.size, 400),
    weight: num(f.weight, 1000),
    lineHeight: num(f.lineHeight, 800),
  };
}

/** Checks and trims what the page reported, so a hostile page can't store arbitrary data. */
export function normalisePageStyle(raw: unknown, readAt = new Date()): PageStyle | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<RawStyle>;
  const loaded = new Set(
    (Array.isArray(r.loaded) ? r.loaded : [])
      .filter((x): x is string => typeof x === "string")
      .map((x) => unquote(x).toLowerCase()),
  );
  const fonts = {
    heading: fontOf(r.heading, loaded),
    body: fontOf(r.body, loaded),
    ui: fontOf(r.ui, loaded),
  };
  // a page that paints body and html transparent shows its background on a wrapper: the fill covering the most area
  const background =
    (typeof r.background === "string" && toHex(r.background)) || rankColours(r.fills, [], 1)[0] || "#ffffff";
  const text1 = rankColours(r.textColors, [], 1)[0] ?? null;
  const accents = rankColours(r.fills, [background, ...(text1 ? [text1] : [])], 6);
  const radii = topNumbers(r.radii, 3, -1)
    .filter((v) => v === -1 || (v > 0 && v <= 200))
    .map((v) => (v === -1 ? "pill" : `${v}px`));
  const s = (r.surfaces ?? {}) as Partial<RawStyle["surfaces"]>;
  const [shadow, border, both, cards] = [s.shadow, s.border, s.both, s.cards].map((v) => num(v, 1e6));
  const surfaces: PageStyle["surfaces"] =
    cards < 2
      ? "flat"
      : both / cards >= 0.3
        ? "shadow and border"
        : shadow >= border && shadow / cards >= 0.3
          ? "shadow"
          : border / cards >= 0.3
            ? "border"
            : "flat";
  const typeScale = topNumbers(r.sizes, 8, 8)
    .filter((v) => v <= 400)
    .sort((a, b) => b - a);
  const style: PageStyle = {
    readAt: readAt.toISOString(),
    fonts,
    fontNames: [...new Set(Object.values(fonts).flatMap((f) => (f ? [f.family] : [])))].join(", "),
    typeScale,
    colors: { background, text: text1, accents },
    radii,
    surfaces,
    sectionPadding: topNumbers(r.sectionPadding, 3, 16).filter((v) => v <= 600),
  };
  if (!style.fontNames && !accents.length && !typeScale.length) return null;
  return style;
}

/** Reads the page's style; null when the page can't be read (a capture never fails for it). */
export async function readPageStyle(page: Pick<Page, "evaluate">): Promise<PageStyle | null> {
  const raw = await page.evaluate<unknown>(PAGE_STYLE_SCRIPT).catch(() => null);
  return normalisePageStyle(raw);
}

/** A resource's stored style (`meta.style`), when it has the shape PIVOT stores; anything else is ignored. */
export function pageStyleOf(meta: Record<string, unknown> | null | undefined): PageStyle | null {
  const s = meta?.style as Partial<PageStyle> | undefined;
  if (!s || typeof s !== "object" || typeof s.readAt !== "string" || !s.fonts || !s.colors) return null;
  if (!Array.isArray(s.typeScale) || !Array.isArray(s.radii) || !Array.isArray(s.colors.accents)) return null;
  return s as PageStyle;
}

/** One line per part, for an agent: "Headings: Inter Display 56px/60 600 (web font)". */
export function pageStyleLines(s: PageStyle): string[] {
  const font = (label: string, f: PageStyleFont | null) =>
    f
      ? `${label}: ${f.family} ${f.size}px${f.lineHeight ? `/${f.lineHeight}` : ""} ${f.weight}${f.webFont ? " (web font)" : " (system font)"}`
      : null;
  return [
    font("Headings", s.fonts.heading),
    font("Body", s.fonts.body),
    font("Buttons", s.fonts.ui),
    s.typeScale.length ? `Type scale: ${s.typeScale.map((v) => `${v}px`).join(", ")}` : null,
    `Colours: background ${s.colors.background}${s.colors.text ? `, text ${s.colors.text}` : ""}${s.colors.accents.length ? `, accents ${s.colors.accents.join(", ")}` : ""}`,
    s.radii.length ? `Radii: ${s.radii.join(", ")}` : null,
    `Cards: ${s.surfaces === "flat" ? "flat (no shadow or border)" : s.surfaces}`,
    s.sectionPadding.length ? `Section padding: ${s.sectionPadding.map((v) => `${v}px`).join(", ")}` : null,
    `Read on ${s.readAt.slice(0, 10)} from the desktop capture${s.colorScheme ? `, ${s.colorScheme} scheme` : ""}.`,
  ].filter((l): l is string => !!l);
}
