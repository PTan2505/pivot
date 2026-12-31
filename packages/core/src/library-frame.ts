// The closed frame a library preview runs in, and a visitor for it (docs/hosted-library-requirements.md, S4 and §8
// steps 7 and 9): the page on an address of its own, in `sandbox="allow-scripts"`, with a policy that allows no
// network, forms or other frames. Every area is opened on a desktop and on a phone; the pictures come from the same
// frame, so what was tried is what is shown.

import { PREVIEW_POLICY } from "./library-fields";

export { PREVIEW_POLICY };

const SITE = "https://library.invalid/";
const PREVIEW = "https://preview.invalid/";

export interface FrameVisit {
  /** The names of the areas opened; empty when the page has no menu. */
  areas: string[];
  /** Areas the menu names that couldn't be pressed here. */
  missed: string[];
  errors: string[];
  outside: string[];
}
export interface FrameReport {
  desktop: FrameVisit;
  phone: FrameVisit;
  /** PNG, by width. */
  shots: { desktop: Buffer; tablet: Buffer; phone: Buffer };
}

const VIEWS = {
  desktop: { width: 1440, height: 900, scale: 1, touch: false },
  tablet: { width: 834, height: 1112, scale: 1, touch: true },
  phone: { width: 390, height: 844, scale: 2, touch: true },
} as const;

const MAX_AREAS = 40;

// runs in the preview: the menu's controls that can be seen, marked so they can be pressed. `known` are the names found
// on the desktop: a phone may keep the same places in a sheet or a dialog that isn't marked up as a menu
const AREAS = `((known) => {
  const seen = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 4 && r.height > 4 && r.right > 0 && r.left < innerWidth && s.visibility !== "hidden" && +s.opacity > 0.1 && !e.closest("[inert]"); };
  const name = (e) => (e.getAttribute("aria-label") || e.innerText || e.title || "").replace(/\\s+/g, " ").trim().slice(0, 60);
  // no place: the search, an arrow that only folds, and the account (a picture made of the letters its name starts with)
  const other = (e, n) => { const [first, ...rest] = (e.innerText || "").trim().split(/\\s+/); return /^(search|find)\\b/i.test(n) || (!first && e.hasAttribute("aria-expanded")) || (/^[A-Z]{2,3}$/.test(first) && rest.map((w) => w[0]).join("").startsWith(first)); };
  document.querySelectorAll("[data-pivot-area]").forEach((e) => e.removeAttribute("data-pivot-area"));
  const out = [];
  const from = known ? "a, button, [role=button], [role=menuitem], [role=tab], [role=option]" : "nav a, nav button, aside a, aside button, [role=navigation] a, [role=navigation] button, [role=tablist] [role=tab]";
  for (const e of document.querySelectorAll(from)) {
    if (!seen(e) || e.disabled || e.getAttribute("aria-disabled") === "true") continue;
    const n = name(e);
    if (!n || out.includes(n) || /\\b(menu|sidebar|fold|collapse)\\b/i.test(n) || other(e, n) || (known && !known.includes(n))) continue;
    e.setAttribute("data-pivot-area", String(out.length));
    out.push(n);
  }
  return out;
})`;

// runs in the preview: the button that opens a menu a small screen hides
const MENU = `(() => {
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.right > 0 && r.left < innerWidth; };
  document.querySelectorAll("[data-pivot-menu]").forEach((e) => e.removeAttribute("data-pivot-menu"));
  const all = [...document.querySelectorAll("button, summary, [role=button]")].filter(seen);
  const says = (e) => e.getAttribute("aria-label") || e.innerText || e.title || "";
  const b = all.find((e) => /\\b(menu|navigation|sidebar|pages|places)\\b/i.test(says(e))) || all.find((e) => e.closest("header, nav") && e.getAttribute("aria-expanded") === "false");
  if (!b) return false;
  b.setAttribute("data-pivot-menu", "");
  return true;
})()`;

/** Opens the preview in its closed frame, visits every area at both widths, and takes the pictures. */
export async function tryPreview(html: string, title: string): Promise<FrameReport> {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  const open = async (view: keyof typeof VIEWS) => {
    const v = VIEWS[view];
    const ctx = await browser.newContext({
      viewport: { width: v.width, height: v.height },
      deviceScaleFactor: v.scale,
      hasTouch: v.touch,
      colorScheme: "light",
    });
    const errors: string[] = [];
    const outside: string[] = [];
    const add = (list: string[], text: string) => {
      const line = text.replace(/\s+/g, " ").slice(0, 240);
      if (list.length < 10 && !list.includes(line)) list.push(line);
    };
    await ctx.route("**/*", (r) => {
      const url = r.request().url();
      if (/^(data|blob):/.test(url)) return r.continue();
      if (url === SITE)
        return r.fulfill({
          contentType: "text/html",
          body: `<!doctype html><style>html,body,iframe{margin:0;border:0;width:100%;height:100%;display:block}</style><iframe sandbox="allow-scripts" title="${title.replace(/[&"<>]/g, "")}" src="${PREVIEW}"></iframe>`,
        });
      if (url === PREVIEW)
        return r.fulfill({
          contentType: "text/html; charset=utf-8",
          headers: { "content-security-policy": PREVIEW_POLICY },
          body: html,
        });
      if (!/\/favicon\.ico$/.test(url)) add(outside, url.slice(0, 160));
      return r.abort("blockedbyclient");
    });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => add(errors, e.message));
    page.on("console", (m) => {
      if (m.type() !== "error") return;
      const text = m.text();
      if (/Content Security Policy|blocked by CSP/i.test(text)) add(outside, text);
      else if (!/^Failed to load resource/.test(text)) add(errors, text);
    });
    await page.goto(SITE, { waitUntil: "load", timeout: 30_000 });
    const frame = page.frames().find((f) => f !== page.mainFrame());
    if (!frame) throw new Error("The closed frame didn't open.");
    await frame.waitForLoadState("load");
    await frame.evaluate("document.fonts.ready.then(() => true)").catch(() => {});
    await page.waitForTimeout(900);
    if (
      !(await frame.evaluate(
        "document.body.innerText.trim().length + document.querySelectorAll('canvas,svg,img').length",
      ))
    )
      add(errors, "The page is empty.");
    return { ctx, page, frame, errors, outside };
  };

  const visit = async (view: "desktop" | "phone", known: Promise<string[]> | null) => {
    const { ctx, page, frame, errors, outside } = await open(view);
    const shot = await page.screenshot({ type: "png" });
    const names = known && (await known);
    const find = () => frame.evaluate(`${AREAS}(${JSON.stringify(names?.length ? names : null)})`) as Promise<string[]>;
    /** The places that can be pressed now, with the menu opened when `wanted` isn't among them. */
    const list = async (wanted?: string) => {
      const found = await find();
      if (wanted ? found.includes(wanted) : found.length > 1) return found;
      if (!(await frame.evaluate(MENU))) return found;
      await frame.click("[data-pivot-menu]", { timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(450);
      const opened = await find();
      return opened.length ? opened : found;
    };
    const first = (await list()).slice(0, MAX_AREAS);
    return {
      first,
      walk: async () => {
        const areas = names?.length ? names : first;
        const visited: string[] = [];
        for (const name of areas) {
          let pressed = false;
          // twice: a menu still sliding shut shows its places for a moment and lets none be pressed
          for (let turn = 0; turn < 2 && !pressed; turn++) {
            if (turn) await page.waitForTimeout(500);
            const at = (await list(name)).indexOf(name);
            if (at >= 0)
              pressed = await frame.click(`[data-pivot-area="${at}"]`, { timeout: 1500 }).then(
                () => true,
                () => false,
              );
          }
          if (!pressed) continue;
          visited.push(name);
          await page.waitForTimeout(350);
          // what it opened over the page doesn't cover the next one
          await page.keyboard.press("Escape");
        }
        await ctx.close();
        return {
          shot,
          report: { areas: visited, missed: areas.filter((a) => !visited.includes(a)), errors, outside },
        };
      },
    };
  };

  try {
    const wide = visit("desktop", null);
    const known = wide.then((v) => v.first);
    known.catch(() => {});
    const [desktop, phone, tablet] = await Promise.all([
      wide.then((v) => v.walk()),
      visit("phone", known).then((v) => v.walk()),
      open("tablet").then(async ({ ctx, page }) => {
        const shot = await page.screenshot({ type: "png" });
        await ctx.close();
        return shot;
      }),
    ]);
    return {
      desktop: desktop.report,
      phone: phone.report,
      shots: { desktop: desktop.shot, phone: phone.shot, tablet },
    };
  } finally {
    await browser.close();
  }
}
