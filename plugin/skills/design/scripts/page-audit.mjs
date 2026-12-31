#!/usr/bin/env node
// Page audit: what a picture of a page can't show, measured in PIVOT's own Chromium (pivot:audit).
//
//   node page-audit.mjs <http://localhost:3000/page …> --out <folder> [--storage <state.json>] [--allow-origin <origin>] [--src <folder>] [--no-speed] [--json]
//   node page-audit.mjs <mockup.html …> --out <folder>
//
// Five areas: the keyboard (Tab is really pressed, from the first control to the last), screen readers (the names and
// roles the browser hands them), widths (320px and wider text spacing), theme (contrast in light and dark, colours
// written by hand in --src) and speed (a slow laptop and a phone, on a production build). mockup-check.mjs measures the
// look at six widths; this one doesn't repeat it.
//
// Nothing but Tab is pressed, every request that could change data is refused, and the browser reaches only this
// machine, so it can run on an app with real data. A running page needs a localhost address; --storage is a sign-in
// state the project's own tests already have (Playwright's storageState).
//
// `must`: someone can't use it, or waits far too long. `should`: it works, and worse than it needs to. What no script
// can tell is listed under "not checked": that is not a pass.
// Writes <page>.audit.json and <page>-tab-order.png to --out.
// Exit code: 0 nothing that must be fixed, 1 something is, 3 couldn't run.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";
import { group, localUrl, withBrowser } from "./mockup-check.mjs";
import { probe } from "./mockup-probe.mjs";
import { guardContext } from "./motion-qa.mjs";

export const VERSION = 1;
export const AREAS = ["keyboard", "screen reader", "widths", "theme", "speed"];
const STOPS = 300; // presses of Tab
const PATIENCE = 45_000; // how long a slow visitor waits for a page
const DESKTOP = { width: 1440, height: 900 };
/** Who the speed is measured for. The two networks are Lighthouse's desktop and mobile ones. */
const VISITORS = {
  "slow laptop": { viewport: DESKTOP, cpu: 4, latency: 40, kbps: 10_240 },
  phone: { viewport: { width: 390, height: 844 }, cpu: 4, latency: 150, kbps: 1638 },
};
/** Google's Web Vitals: up to the first number is good, over the second is poor. */
const VITALS = { lcp: [2500, 4000], cls: [0.1, 0.25], blocked: [200, 600] };
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const DEV =
  /\/@vite\/|\/@react-refresh|webpack-hmr|hmr-client|webpack-dev-server|\/_next\/static\/development\/|\[turbopack\]|\/__nuxt_devtools|\/sockjs-node/i;
const isUrl = (t) => /^https?:\/\//i.test(t);
const STILL =
  "*,*::before,*::after{transition:none!important;animation-duration:0s!important;animation-delay:0s!important;caret-color:transparent!important}";
/** The spacing of WCAG 1.4.12: text must survive a reader who asks for it. */
const SPACED =
  "*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}";

/** Helpers for the functions below, put on the page once. In the page. */
function tools() {
  const short = (el) => {
    const cls = [...(el.classList ?? [])].slice(0, 2).join(".");
    return el.tagName.toLowerCase() + (el.id ? `#${el.id}` : cls ? `.${cls}` : "");
  };
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return {
      x: Math.round(r.left + scrollX),
      y: Math.round(r.top + scrollY),
      w: Math.round(r.width),
      h: Math.round(r.height),
    };
  };
  const seen = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  const said = (el) =>
    (el.getAttribute("aria-label") || el.innerText || el.getAttribute("placeholder") || el.getAttribute("title") || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 40);
  const CONTROL =
    "a[href],button,input:not([type=hidden]),select,textarea,summary,[contenteditable=''],[contenteditable=true],[role=button],[role=link],[role=checkbox],[role=switch],[role=radio],[role=tab],[role=menuitem],[role=option],[role=slider],[role=combobox],[role=textbox],[role=treeitem]";
  const about = (el) => ({ selector: short(el), box: box(el), name: said(el) });
  /** Everything about a control that could show the keyboard is on it: itself, what holds it and what follows it. */
  const look = (el) => {
    const parts = [el, el.parentElement, el.parentElement?.parentElement, el.nextElementSibling].filter(Boolean);
    const read = (e, pseudo) => {
      const s = getComputedStyle(e, pseudo);
      const line = s.outlineStyle === "none" || parseFloat(s.outlineWidth) === 0 ? "" : `${s.outline}`;
      return [
        line,
        s.boxShadow,
        s.borderColor,
        s.borderWidth,
        s.backgroundColor,
        s.color,
        s.textDecorationLine,
        s.transform,
        s.opacity,
      ].join("~");
    };
    return parts.map((e) => read(e) + read(e, "::before") + read(e, "::after")).join("|");
  };
  globalThis.__audit = { short, box, seen, said, about, look, CONTROL, stops: [], looks: [] };
}

/** Where the keyboard is now. In the page. */
function stop() {
  const A = globalThis.__audit;
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  if (!el || el === document.body || el === document.documentElement) return { end: true };
  const before = A.stops.indexOf(el);
  if (before >= 0) return { again: before };
  const n = A.stops.push(el) - 1;
  A.looks.push(A.look(el));
  const r = el.getBoundingClientRect();
  // a drawn checkbox keeps its real field tiny or see-through, over or beside the part people see
  const drawn =
    el.matches("input") && [el.closest("label"), el.nextElementSibling, el.parentElement].some((e) => e && A.seen(e));
  const visible = A.seen(el) || drawn;
  let covered = "";
  if (A.seen(el) && r.bottom > 0 && r.top < innerHeight) {
    const at = [
      [0.5, 0.5],
      [0.1, 0.2],
      [0.9, 0.2],
      [0.1, 0.8],
      [0.9, 0.8],
    ].map(([x, y]) => document.elementFromPoint(r.left + r.width * x, r.top + r.height * y));
    const over = at.filter((e) => e && !el.contains(e) && !e.contains(el) && !el.closest("label")?.contains(e));
    if (over.length === at.length && getComputedStyle(el).pointerEvents !== "none") covered = A.short(over[0]);
  }
  return {
    n,
    ...A.about(el),
    tag: el.tagName,
    typed: el.matches(
      "input:not([type=checkbox],[type=radio],[type=button],[type=submit],[type=range]),textarea,[contenteditable]",
    ),
    kind: `${el.tagName}|${[...el.classList].sort().join(".")}|${el.getAttribute("role") ?? ""}`,
    visible,
    covered,
  };
}

/** Which stops look the same with the keyboard on them as without, once it has left. In the page. */
function unmarked() {
  const A = globalThis.__audit;
  document.activeElement?.blur?.();
  return A.stops.flatMap((el, n) => (el.isConnected && A.look(el) === A.looks[n] ? [n] : []));
}

/** Controls the keyboard never came to, once it has been everywhere. In the page. */
function unreached() {
  const A = globalThis.__audit;
  const reached = new Set(A.stops);
  // one stop for the whole group, arrows inside it: how tabs, menus, lists and toolbars are meant to work
  const GROUP =
    "[role=tablist],[role=menu],[role=menubar],[role=listbox],[role=radiogroup],[role=toolbar],[role=tree],[role=grid]";
  const grouped = (el) => {
    const g = el.closest(GROUP);
    if (g && (reached.has(g) || A.stops.some((s) => g.contains(s)))) return true;
    return (
      el.matches("input[type=radio]") &&
      A.stops.some((s) => s.matches("input[type=radio]") && s.name === el.name && s.form === el.form)
    );
  };
  const twin = (el) =>
    A.stops.some(
      (s) => (el.href && s.href === el.href) || (A.said(el) && A.said(s) === A.said(el) && s.tagName === el.tagName),
    );
  return [...document.querySelectorAll(A.CONTROL)]
    .filter(
      (el) =>
        A.seen(el) &&
        !reached.has(el) &&
        !el.closest("[disabled],[aria-disabled=true],[inert],[aria-hidden=true],.pv-bar") &&
        !el.parentElement?.closest("a[href],button") &&
        !grouped(el) &&
        !twin(el),
    )
    .map((el) => ({ ...A.about(el), tabindex: el.getAttribute("tabindex") }));
}

/** Things that look pressable and are no control, marked for a look at their listeners. In the page. */
function pressable() {
  const A = globalThis.__audit;
  const out = [];
  for (const el of document.body.querySelectorAll("*")) {
    if (out.length >= 80) break;
    if (getComputedStyle(el).cursor !== "pointer") continue;
    if (el.parentElement && getComputedStyle(el.parentElement).cursor === "pointer") continue;
    if (el.closest(`${A.CONTROL},label,[tabindex],.pv-bar`) || !A.seen(el)) continue;
    el.setAttribute("data-audit-press", String(out.length));
    const key = Object.keys(el).find((k) => k.startsWith("__reactProps$"));
    const props = key ? el[key] : {};
    const own = !!(el.onclick || props.onClick || props.onMouseDown || props.onPointerDown || el._vei?.onClick);
    out.push({ ...A.about(el), own, holds: el.querySelectorAll(A.CONTROL).length });
  }
  return out;
}

/** What the page tells a screen reader about itself, beside the names. In the page. */
function structure() {
  const A = globalThis.__audit;
  const found = [];
  const page = { selector: "html", box: { x: 0, y: 0, w: innerWidth, h: innerHeight }, name: "" };
  const add = (rule, level, what, el) => found.push({ rule, level, what, ...(el ? A.about(el) : page) });
  if (!document.documentElement.lang.trim())
    add("no-lang", "error", "the page doesn't say its language, so it is read out in the wrong voice");
  if (!document.title.trim())
    add("no-title", "error", "the page has no title: tabs and screen readers have nothing to call it");
  const view = document.querySelector("meta[name=viewport]")?.content ?? "";
  if (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*(0|1)(\.\d+)?\s*(,|$)/i.test(view))
    add("zoom-blocked", "error", `zooming in is turned off on phones (${view})`);
  if (!document.querySelector("main,[role=main]"))
    add("no-main", "warning", "no <main>: nobody can jump past the menu to the content");
  // a heading clipped away for the eye (Tailwind's sr-only) is still read out, so what counts is what is said, not seen
  const heads = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter(
    (h) =>
      h.checkVisibility({ visibilityProperty: true }) &&
      (A.seen(h) || A.said(h)) &&
      !h.closest("[inert],[aria-hidden=true],[data-mockup-note]"),
  );
  if (!heads.some((h) => h.tagName === "H1")) add("no-h1", "warning", "no main heading (h1) says what this page is");
  heads.forEach((h, i) => {
    const step = i ? h.tagName[1] - heads[i - 1].tagName[1] : 0;
    if (step > 1)
      add(
        "heading-skips",
        "warning",
        `"${A.said(h)}" is an h${h.tagName[1]} right after an h${heads[i - 1].tagName[1]}`,
        h,
      );
  });
  for (const el of document.querySelectorAll("[aria-hidden=true]"))
    for (const c of el.querySelectorAll(A.CONTROL))
      if (c.tabIndex >= 0 && A.seen(c) && !c.closest("[inert]"))
        add("hidden-control", "error", `"${A.said(c)}" can be reached, inside a part hidden from screen readers`, c);
  for (const el of document.querySelectorAll("[tabindex]"))
    if (el.tabIndex > 0)
      add("tab-order-forced", "warning", `tabindex ${el.tabIndex} pulls it out of the page's own order`, el);
  for (const el of [...document.querySelectorAll("[aria-labelledby],[aria-describedby]")].filter(A.seen))
    for (const a of ["aria-labelledby", "aria-describedby"])
      for (const id of (el.getAttribute(a) ?? "").split(/\s+/).filter(Boolean))
        if (!el.getRootNode().getElementById?.(id))
          add("broken-reference", "warning", `${a} points to "${id}", which isn't there`, el);
  for (const el of document.querySelectorAll(
    "input:not([type=hidden],[type=submit],[type=button],[type=reset],[type=image]),textarea,select",
  )) {
    if (!A.seen(el) || el.labels?.length || el.matches("[aria-label],[aria-labelledby],[title]")) continue;
    if (el.placeholder)
      add(
        "placeholder-only",
        "warning",
        `"${el.placeholder}" is the field's only label, and it goes once you type`,
        el,
      );
  }
  // someone who steers by voice says what they see: the longest line shown, not the initials of an avatar beside it
  const plain = (t) =>
    t
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  for (const el of document.querySelectorAll("a[href][aria-label],button[aria-label],[role=button][aria-label]")) {
    if (!A.seen(el)) continue;
    const lines = [];
    const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t = texts.nextNode(); t; t = texts.nextNode())
      if (t.data.trim() && A.seen(t.parentElement) && !t.parentElement.closest("[aria-hidden=true]"))
        lines.push(t.data.trim());
    const shown = lines.sort((a, b) => b.length - a.length)[0] ?? "";
    if (plain(shown).length > 2 && !plain(el.getAttribute("aria-label")).includes(plain(shown)))
      add(
        "said-differently",
        "warning",
        `shows "${shown.slice(0, 40)}" and is called "${el.getAttribute("aria-label")}": saying what you see doesn't press it`,
        el,
      );
  }
  return found;
}

/** Parts whose text is cut off now. In the page. */
function cut() {
  const A = globalThis.__audit;
  const out = [];
  for (const el of document.body.querySelectorAll("*")) {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || !A.seen(el)) continue;
    const s = getComputedStyle(el);
    const tall =
      /hidden|clip/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 3 && s.webkitLineClamp === "none";
    const wide =
      /hidden|clip/.test(s.overflowX) && s.textOverflow !== "ellipsis" && el.scrollWidth > el.clientWidth + 2;
    if (tall || wide) out.push(A.about(el));
  }
  return out;
}

/** What makes the page scroll sideways. In the page. */
function sideways() {
  const A = globalThis.__audit;
  const root = document.scrollingElement;
  const over = root.scrollWidth - root.clientWidth;
  if (over <= 1) return null;
  const scrolls = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement)
      if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) return true;
    return false;
  };
  const wide = [...document.body.querySelectorAll("*")]
    .filter((el) => A.seen(el) && el.getBoundingClientRect().right > root.clientWidth + 1 && !scrolls(el))
    .sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)[0];
  return { over, ...A.about(wide ?? document.body) };
}

/** The page's ground and its large painted parts. In the page. */
function grounds() {
  const A = globalThis.__audit;
  const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgba = (v) => {
    c.clearRect(0, 0, 1, 1);
    c.fillStyle = v;
    c.fillRect(0, 0, 1, 1);
    return [...c.getImageData(0, 0, 1, 1).data];
  };
  const light = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const solid = (el) => {
    const v = rgba(getComputedStyle(el).backgroundColor);
    return v[3] > 230 ? v : null;
  };
  const scheme = getComputedStyle(document.documentElement).colorScheme;
  // what is painted behind the middle of the page
  let ground = null;
  for (let el = document.elementFromPoint(innerWidth / 2, 4); el && !ground; el = el.parentElement) ground = solid(el);
  ground ??=
    solid(document.body) ??
    solid(document.documentElement) ??
    (/dark/.test(scheme) && matchMedia("(prefers-color-scheme: dark)").matches
      ? [18, 18, 18, 255]
      : [255, 255, 255, 255]);
  const parts = [];
  for (const el of document.body.querySelectorAll("*")) {
    const r = el.getBoundingClientRect();
    if (r.width < 160 || r.height < 60 || !A.seen(el) || el.matches("img,video,canvas,iframe,svg *")) continue;
    const v = solid(el);
    if (v) parts.push({ ...A.about(el), light: light(v) });
    if (parts.length >= 400) break;
  }
  return { ground: light(ground), scheme, parts };
}

/** The pictures: how big they are and how big they are shown. In the page. */
function pictures() {
  const A = globalThis.__audit;
  const bytes = new Map(performance.getEntriesByType("resource").map((e) => [e.name, e.encodedBodySize]));
  return [...document.images]
    .filter((i) => i.naturalWidth && A.seen(i))
    .map((i) => ({
      ...A.about(i),
      file: i.currentSrc.split(/[?#]/)[0].split("/").pop().slice(0, 60),
      natural: i.naturalWidth * i.naturalHeight,
      shown: i.clientWidth * i.clientHeight,
      size: `${i.naturalWidth}×${i.naturalHeight}`,
      bytes: bytes.get(i.currentSrc) ?? 0,
    }));
}

/** What moves without end although less motion was asked for. In the page. */
function restless() {
  const A = globalThis.__audit;
  return document
    .getAnimations()
    .filter(
      (a) => a.playState === "running" && a.effect?.getComputedTiming().iterations === Infinity && a.effect.target,
    )
    .map((a) => A.about(a.effect.target))
    .filter((e) => e.box.w * e.box.h > 0);
}

/** Watches the page load, from before its first script. In the page. */
function watchVitals() {
  const v = (globalThis.__vitals = { lcp: 0, cls: 0, blocked: 0, lcpAt: "", lazy: false, shifts: [] });
  const on = (type, f) => new PerformanceObserver((l) => l.getEntries().forEach(f)).observe({ type, buffered: true });
  on("largest-contentful-paint", (e) => {
    v.lcp = e.startTime;
    v.lazy = e.element?.loading === "lazy";
    v.lcpAt = e.element
      ? e.element.tagName.toLowerCase() + (e.element.classList[0] ? `.${e.element.classList[0]}` : "")
      : "";
  });
  on("layout-shift", (e) => {
    if (e.hadRecentInput) return;
    v.cls += e.value;
    for (const s of e.sources ?? [])
      if (s.node?.tagName)
        v.shifts.push(s.node.tagName.toLowerCase() + (s.node.classList?.[0] ? `.${s.node.classList[0]}` : ""));
  });
  on("longtask", (e) => (v.blocked += Math.max(0, e.duration - 50)));
}

const kb = (n) => `${Math.round(n / 1024)} KB`;
const seconds = (ms) => `${(ms / 1000).toFixed(1)}s`;
const PAGE = { selector: "page", box: { x: 0, y: 0, w: 0, h: 0 }, name: "" };
const finding = (area, el, rule, level, what, at = "1440px") => ({
  area,
  rule,
  level,
  what,
  selector: el.selector,
  box: el.box,
  at,
});

/** Opens pages of one target, each in a context of its own that can change nothing. */
function opener(browser, target, { storage, notes }) {
  const live = isUrl(target);
  const href = live ? target : pathToFileURL(target).href;
  return async (options = {}, prepare = async () => {}, timeout = 15_000) => {
    const context = await browser.newContext({
      viewport: DESKTOP,
      reducedMotion: "reduce",
      ...(live ? { bypassCSP: true, ...(storage ? { storageState: storage } : {}) } : {}),
      ...options,
    });
    await guardContext(context);
    // the gate can't see a method inside TLS: refuse writes here too
    if (live)
      await context.route("**/*", (r) => {
        if (SAFE_METHODS.has(r.request().method())) return r.continue();
        notes.writes.add(`${r.request().method()} ${new URL(r.request().url()).pathname}`);
        return r.abort();
      });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    const requests = [];
    page.on("request", (r) => {
      requests.push({ url: r.url(), method: r.method(), type: r.resourceType(), at: Date.now() });
      if (DEV.test(r.url())) notes.dev = true;
    });
    page.on("requestfailed", (r) => {
      const u = new URL(r.url());
      if (
        /^https?:$/.test(u.protocol) &&
        !/^(localhost|127\.|\[::1\])/.test(u.hostname) &&
        !u.hostname.endsWith(".localhost")
      )
        notes.refused.add(u.host);
    });
    await prepare(page);
    await page.goto(href, { waitUntil: "load", timeout }).catch(async (e) => {
      await context.close();
      throw e;
    });
    if (live) await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});
    await page.evaluate(() => document.fonts.ready.then(() => true)).catch(() => {});
    await page.evaluate(tools);
    return { page, context, requests };
  };
}

/** Presses Tab from the top of the page until it comes round, and says where it can't go or can't be seen. */
export async function walkKeyboard(page, { out = null } = {}) {
  const found = [];
  const stops = [];
  const add = (el, rule, level, what) => found.push(finding("keyboard", el, rule, level, what));
  await page.addStyleTag({ content: STILL });
  await page.evaluate(() => {
    document.activeElement?.blur?.();
    scrollTo(0, 0);
  });
  let finished = false;
  let stuck = null;
  let held = 0;
  for (let i = 0; i < STOPS + 40 && !finished; i++) {
    await page.keyboard.press("Tab");
    const s = await page.evaluate(stop);
    if (s.end) finished = true;
    else if (s.again === undefined) {
      stops.push(s);
      held = 0;
      if (stops.length >= STOPS) break;
    } else if (s.again === stops.length - 1) {
      // a date field has several parts, a frame its own controls: a while is fine, for ever is not
      if (++held > (stops[s.again].tag === "IFRAME" ? 60 : 8)) {
        stuck = stops[s.again];
        break;
      }
    } else {
      finished = true;
      if (s.again > 0) stuck = stops[s.again];
    }
  }
  const missed = finished || stuck ? await page.evaluate(unreached) : [];
  // round and round in one part is right for an open dialog, and a trap when the rest of the page can't be reached
  const modal = await page.evaluate(
    () => !![...document.querySelectorAll("dialog[open],[aria-modal=true]")].some((d) => globalThis.__audit.seen(d)),
  );
  if (stuck && !modal && (missed.length || held))
    add(stuck, "keyboard-trap", "error", `Tab gets into "${stuck.name || stuck.selector}" and never gets out`);
  else if (!modal)
    for (const el of missed)
      add(
        el,
        "not-reachable",
        "error",
        `"${el.name || el.selector}" can't be reached with Tab${el.tabindex ? ` (tabindex ${el.tabindex})` : ""}`,
      );
  const unseen = new Map(); // one of each kind: its like is styled the same
  for (const n of await page.evaluate(unmarked)) {
    const el = stops[n];
    if (el?.visible && el.tag !== "IFRAME" && !unseen.has(el.kind)) unseen.set(el.kind, el);
  }
  for (const s of stops) {
    if (!s.visible) add(s, "focus-lost", "error", `Tab goes to "${s.name || s.selector}", which nobody can see`);
    else if (s.covered)
      add(s, "focus-covered", "error", `"${s.name || s.selector}" is under ${s.covered} when Tab reaches it`);
  }
  // one missing style is usually behind all of them: one finding for the ones pressed, one for the fields typed in, where
  // the caret helps a little
  for (const typed of [false, true]) {
    const bare = [...unseen.values()].filter((el) => !!el.typed === typed);
    if (!bare.length) continue;
    const some = bare.slice(0, 4).map((el) => `"${el.name || el.selector}"`);
    add(
      bare[0],
      "no-focus-ring",
      typed ? "warning" : "error",
      `nothing shows that the keyboard is on ${some.join(", ")}${bare.length > 4 ? ` and ${bare.length - 4} more kinds of control` : ""}`,
    );
  }

  // what looks pressable and is no control
  const cdp = await page.context().newCDPSession(page);
  for (const [i, el] of (await page.evaluate(pressable)).entries()) {
    let listens = el.own;
    if (!listens) {
      const { result } = await cdp.send("Runtime.evaluate", {
        expression: `document.querySelector('[data-audit-press="${i}"]')`,
      });
      if (result.objectId) {
        const { listeners } = await cdp.send("DOMDebugger.getEventListeners", { objectId: result.objectId });
        listens = listeners.some((l) => /^(click|mousedown|pointerdown|mouseup)$/.test(l.type));
      }
    }
    const name = el.name || el.selector;
    if (el.holds) {
      if (listens)
        add(
          el,
          "mouse-only-row",
          "warning",
          `"${name}" opens with a click: check that something inside it does the same from the keyboard`,
        );
    } else if (listens) add(el, "mouse-only", "error", `"${name}" works with a mouse only: it is no button or link`);
    else add(el, "looks-pressable", "warning", `"${name}" has the pressing hand and is no button or link`);
  }
  await cdp.detach();

  if (out && stops.length) {
    await page.evaluate((all) => {
      const layer = Object.assign(document.createElement("div"), { id: "__audit-order" });
      layer.style.cssText = "position:absolute;left:0;top:0;z-index:2147483647;pointer-events:none";
      for (const s of all) {
        const n = document.createElement("b");
        n.textContent = s.n + 1;
        n.style.cssText = `position:absolute;left:${Math.max(0, s.box.x - 6)}px;top:${Math.max(0, s.box.y - 6)}px;font:700 11px/16px system-ui;min-width:16px;padding:0 3px;box-sizing:border-box;text-align:center;border-radius:8px;background:#d3134a;color:#fff`;
        layer.append(n);
      }
      document.body.append(layer);
      document.activeElement?.blur?.();
    }, stops);
    await page.screenshot({ path: out, fullPage: true });
    await page.evaluate(() => document.getElementById("__audit-order").remove());
  }
  return { findings: found, stops: stops.length, complete: finished || !!stuck };
}

/** Controls and pictures a screen reader has no name for, from the browser's own accessibility tree. */
async function names(page) {
  const NAMED = new Set([
    "button",
    "link",
    "textbox",
    "searchbox",
    "combobox",
    "listbox",
    "checkbox",
    "radio",
    "switch",
    "slider",
    "spinbutton",
    "tab",
    "menuitem",
    "image",
    "dialog",
  ]);
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  const found = [];
  for (const n of nodes) {
    if (n.ignored || !NAMED.has(n.role?.value) || n.name?.value?.trim() || !n.backendDOMNodeId) continue;
    const { object } = await cdp.send("DOM.resolveNode", { backendNodeId: n.backendDOMNodeId }).catch(() => ({}));
    if (!object?.objectId) continue;
    const { result } = await cdp.send("Runtime.callFunctionOn", {
      objectId: object.objectId,
      functionDeclaration:
        "function(){const e=this.nodeType===1?this:this.parentElement;return e&&__audit.seen(e)&&!e.closest('.pv-bar')?{...__audit.about(e),tag:e.tagName,only:!!e.closest('a,button')&&!(e.closest('a,button').innerText||'').trim()}:null}",
      returnByValue: true,
    });
    const el = result.value;
    if (!el) continue;
    if (n.role.value === "image") {
      if (el.tag === "IMG")
        found.push(
          finding(
            "screen reader",
            el,
            "no-alt",
            el.only ? "error" : "warning",
            "a picture with no alt: describe it, or give it an empty alt when it only decorates",
          ),
        );
    } else
      found.push(
        finding(
          "screen reader",
          el,
          "no-name",
          "error",
          `a ${n.role.value} with no name: a screen reader says only "${n.role.value}"`,
        ),
      );
  }
  await cdp.detach();
  return found;
}

/** Light and dark, side by side: what can't be read in either, and what stayed behind when the page turned dark. */
async function themes(open) {
  const at = async (colorScheme) => {
    const { page, context } = await open({ colorScheme });
    try {
      await page.addStyleTag({ content: STILL });
      return {
        ...(await page.evaluate(grounds)),
        unread: (await page.evaluate(probe, { phone: false })).filter((f) => f.rule === "contrast"),
      };
    } finally {
      await context.close();
    }
  };
  const [light, dark] = await Promise.all([at("light"), at("dark")]);
  const both = Math.abs(light.ground - dark.ground) > 0.3;
  const found = light.unread.map((f) => ({ ...f, area: "theme", at: both ? "light" : "1440px" }));
  if (both) {
    found.push(...dark.unread.map((f) => ({ ...f, area: "theme", at: "dark" })));
    const same = (p) => light.parts.some((q) => q.selector === p.selector && Math.abs(q.light - p.light) < 0.02);
    for (const p of dark.parts.filter((p) => p.light > 0.85 && dark.ground < 0.3 && same(p)))
      found.push(
        finding(
          "theme",
          p,
          "stays-light",
          "warning",
          `"${p.name || p.selector}" keeps its light ground on the dark page`,
          "dark",
        ),
      );
    if (!/dark/.test(dark.scheme))
      found.push(
        finding(
          "theme",
          PAGE,
          "no-color-scheme",
          "warning",
          "color-scheme isn't set: scrollbars and the browser's own controls stay light on the dark page",
          "dark",
        ),
      );
  }
  return { findings: found, both, ground: light.ground };
}

/** Colours written by hand in the code of the interface, where the project has tokens for them. */
export function handWritten(dir) {
  // solid ones: a see-through black or white is a veil or a shadow, seldom a colour of its own
  const COLOUR =
    /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b|\b(?:rgb|hsl)\(\s*[\d.][^)/]*\)|\b(?:oklch|oklab|lab|lch)\(\s*[\d.][^)/]*\)/gi;
  const tokens = new Map();
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (/^(node_modules|dist|build|out|coverage|public|vendor|\..*|__.*|tests?|stories)$/.test(e.name)) continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else if (/\.(css|scss|less|tsx|jsx|vue|svelte|astro)$/.test(e.name) && !/\.(test|spec|stories)\./.test(e.name))
        files.push(f);
    }
  };
  walk(dir);
  const texts = files.map((f) => [f, fs.readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "")]);
  // a colour given to a custom property is a token: that is where it belongs
  const TOKEN = /(--[\w-]+)\s*:\s*([^;}]+)/g;
  for (const [, t] of texts)
    for (const m of t.matchAll(TOKEN))
      if (/^#[0-9a-f]{3,8}$/i.test(m[2].trim())) tokens.set(m[2].trim().toLowerCase(), m[1]);
  const uses = [];
  for (const [f, t] of texts) {
    const rest = t.replace(TOKEN, "").replace(/url\([^)]*\)|href=["'`]#[^"'`]*["'`]/g, "");
    const all = rest.match(COLOUR) ?? [];
    if (all.length)
      uses.push({
        file: path.relative(dir, f),
        count: all.length,
        known: [...new Set(all.map((c) => c.toLowerCase()).filter((c) => tokens.has(c)))].map(
          (c) => `${c} is ${tokens.get(c)}`,
        ),
      });
  }
  uses.sort((a, b) => b.count - a.count);
  return { tokens: tokens.size, files: files.length, uses };
}

/** Loads the page as someone with less than this machine does, and says what makes them wait. */
async function speed(open, notes) {
  const found = [];
  const add = (el, rule, level, what, at) => found.push(finding("speed", el, rule, level, what, at));
  const numbers = {};
  // first at full speed: what it loads, what of it runs, and what it does when left alone
  const errors = [];
  const bad = [];
  const scripts = [];
  const { page, context, requests } = await open({ reducedMotion: "no-preference" }, async (p) => {
    p.on("pageerror", (e) => errors.push(e.message.split("\n")[0].slice(0, 160)));
    p.on("response", (r) => {
      if (r.status() >= 400)
        bad.push({ status: r.status(), path: new URL(r.url()).pathname, type: r.request().resourceType() });
      if (r.request().resourceType() === "script")
        scripts.push(
          r
            .body()
            .then((b) => ({ url: r.url(), raw: b.length, sent: zlib.gzipSync(b).length }))
            .catch(() => null),
        );
    });
    await p.coverage.startJSCoverage({ resetOnNavigation: false });
  });
  try {
    const images = await page.evaluate(pictures);
    const used = await page.coverage.stopJSCoverage();
    const loaded = requests.length;
    await page.waitForTimeout(4000);
    const idle = requests.slice(loaded).filter((r) => /fetch|xhr/.test(r.type) && !DEV.test(r.url));
    const count = (list, key) => list.reduce((m, r) => m.set(key(r), (m.get(key(r)) ?? 0) + 1), new Map());
    const polled = count(idle, (r) => new URL(r.url).pathname);
    for (const [u, n] of polled)
      if (n >= 3) add(PAGE, "asks-nonstop", "warning", `asks ${u} ${n} times in 4 seconds while nobody does anything`);
    const once = requests
      .slice(0, loaded)
      .filter((r) => /fetch|xhr/.test(r.type) && r.method === "GET" && !DEV.test(r.url));
    for (const [u, n] of count(once, (r) => r.url))
      if (n > 1 && !notes.dev && !polled.has(new URL(u).pathname))
        add(PAGE, "asked-twice", "warning", `loads ${new URL(u).pathname} ${n} times to open`);
    for (const m of new Set(errors)) add(PAGE, "page-error", "error", `an error stops a script: ${m}`);
    for (const b of new Map(bad.map((b) => [b.path, b])).values())
      add(
        PAGE,
        "failed-request",
        /script|stylesheet|document/.test(b.type) ? "error" : "warning",
        `${b.path} answers ${b.status}`,
      );
    for (const i of images) {
      const spare = 1 - (i.shown * 4) / i.natural; // twice the size each way is right for a sharp screen
      if (spare > 0.4 && i.bytes * spare > 60 * 1024)
        add(
          i,
          "big-picture",
          "warning",
          `${i.file} is ${i.size} and ${kb(i.bytes)}, shown at ${i.box.w}×${i.box.h}: about ${kb(i.bytes * spare)} too much`,
        );
    }
    const js = (await Promise.all(scripts)).filter(Boolean);
    numbers.script = js.reduce((n, s) => n + s.sent, 0);
    if (!notes.dev && js.length) {
      let raw = 0;
      let idleBytes = 0;
      for (const s of used) {
        if (!s.source || !js.some((j) => j.url === s.url)) continue;
        const run = new Uint8Array(s.source.length);
        // inner ranges come after the ones they are in
        for (const f of s.functions) for (const r of f.ranges) run.fill(r.count ? 1 : 0, r.startOffset, r.endOffset);
        raw += run.length;
        idleBytes += run.length - run.reduce((n, b) => n + b, 0);
      }
      numbers.unused = raw ? idleBytes / raw : 0;
      if (numbers.script > 350 * 1024)
        add(
          PAGE,
          "much-script",
          numbers.script > 900 * 1024 ? "error" : "warning",
          `${kb(numbers.script)} of JavaScript (compressed) to open this page, ${Math.round(numbers.unused * 100)}% of it not used by then`,
        );
    }
    if (!notes.dev) {
      const fonts = new Set(requests.filter((r) => r.type === "font").map((r) => r.url));
      if (fonts.size > 5) add(PAGE, "many-fonts", "warning", `${fonts.size} font files to open this page`);
    }
  } finally {
    await context.close();
  }

  // a development server sends everything it has, unpacked: how long that takes says nothing about the product
  if (notes.dev) return { findings: found, numbers };

  // then as two visitors, twice each, and once more when the two don't agree. One at a time: they share a processor
  for (const [who, v] of Object.entries(VISITORS)) {
    const runs = [];
    for (let i = 0; i < 3; i++) {
      const { page: p, context: c } = await open(
        { viewport: v.viewport, reducedMotion: "no-preference" },
        async (p) => {
          await p.addInitScript(watchVitals);
          const cdp = await p.context().newCDPSession(p);
          await cdp.send("Network.enable");
          const rate = (v.kbps * 1024) / 8;
          await cdp.send("Network.emulateNetworkConditions", {
            offline: false,
            latency: v.latency,
            downloadThroughput: rate,
            uploadThroughput: rate / 2,
          });
          await cdp.send("Emulation.setCPUThrottlingRate", { rate: v.cpu });
        },
        PATIENCE,
      ).catch((e) => {
        if (/Timeout/.test(e.message)) return {};
        throw e;
      });
      if (!p) break;
      await p.waitForTimeout(300);
      runs.push(await p.evaluate(() => globalThis.__vitals));
      await c.close();
      if (i === 1 && Math.abs(runs[0].lcp - runs[1].lcp) < 0.15 * Math.max(runs[0].lcp, runs[1].lcp)) break;
    }
    if (!runs.length) {
      add(PAGE, "slow-to-show", "error", `isn't loaded after ${seconds(PATIENCE)}`, who);
      continue;
    }
    runs.sort((a, b) => a.lcp - b.lcp);
    const mid = runs[Math.floor((runs.length - 1) / 2)];
    numbers[who] = { lcp: Math.round(mid.lcp), cls: +mid.cls.toFixed(3), blocked: Math.round(mid.blocked) };
    const grade = (key) => (mid[key] > VITALS[key][1] ? "error" : mid[key] > VITALS[key][0] ? "warning" : null);
    const at = { selector: mid.lcpAt || "page", box: PAGE.box };
    if (grade("lcp"))
      add(
        at,
        "slow-to-show",
        grade("lcp"),
        `the main content shows after ${seconds(mid.lcp)} (good is 2.5s)${mid.lazy ? ", and it is a picture told to load late" : ""}`,
        who,
      );
    if (grade("blocked"))
      add(
        PAGE,
        "frozen-while-loading",
        grade("blocked"),
        `doesn't answer for ${Math.round(mid.blocked)}ms while it loads (good is 200ms)`,
        who,
      );
    if (grade("cls"))
      add(
        { selector: mid.shifts[0] ?? "page", box: PAGE.box },
        "jumps-while-loading",
        grade("cls"),
        `parts jump while it loads, ${mid.cls.toFixed(2)} in all (good is 0.1): ${[...new Set(mid.shifts)].slice(0, 3).join(", ")}`,
        who,
      );
  }
  return { findings: found, numbers };
}

/** Audits one page. */
export async function audit(browser, target, { out = null, storage = null, src = null, timed = true } = {}) {
  const notes = { dev: false, refused: new Set(), writes: new Set() };
  const open = opener(browser, target, { storage, notes });
  const name = nameOf(target);
  const reading = async () => {
    const { page, context } = await open();
    try {
      const found = [
        ...(await page.evaluate(structure)).map((f) => ({ ...f, area: "screen reader", at: "1440px" })),
        ...(await names(page)),
        ...(await page.evaluate(restless)).map((el) =>
          finding(
            "theme",
            el,
            "never-rests",
            "warning",
            `"${el.name || el.selector}" keeps moving for someone who asked for less motion`,
          ),
        ),
      ];
      const keys = await walkKeyboard(page, { out: out && path.join(out, `${name}-tab-order.png`) });
      return { found: [...found, ...keys.findings], keys };
    } finally {
      await context.close();
    }
  };
  const fitting = async () => {
    const { page, context } = await open({ viewport: { width: 320, height: 640 } });
    try {
      const found = [];
      const wide = await page.evaluate(sideways);
      if (wide)
        found.push(
          finding(
            "widths",
            wide,
            "too-wide-at-320",
            "error",
            `scrolls ${wide.over}px sideways at 320px, which is also a 1280px window zoomed to 400%`,
            "320px",
          ),
        );
      await page.setViewportSize(DESKTOP);
      await page.addStyleTag({ content: STILL });
      const before = new Set((await page.evaluate(cut)).map((e) => e.selector + e.name));
      await page.addStyleTag({ content: SPACED });
      for (const el of await page.evaluate(cut))
        if (!before.has(el.selector + el.name))
          found.push(
            finding(
              "widths",
              el,
              "cut-when-spaced",
              "warning",
              `"${el.name}" is cut off when a reader spaces the text out`,
            ),
          );
      return found;
    } finally {
      await context.close();
    }
  };
  const [read, fit, theme] = await Promise.all([reading(), fitting(), themes(open)]);
  const fast = timed && isUrl(target) ? await speed(open, notes) : null;
  const findings = AREAS.flatMap((area) =>
    group([...read.found, ...fit, ...theme.findings, ...(fast?.findings ?? [])].filter((f) => f.area === area)).map(
      (g) => ({ area, ...g }),
    ),
  );
  const colours = src ? handWritten(src) : null;
  const hand = colours?.uses.reduce((n, u) => n + u.count, 0) ?? 0;
  if (hand && colours.tokens) {
    const known = colours.uses.flatMap((u) => u.known);
    findings.push({
      area: "theme",
      ...finding(
        "theme",
        { selector: colours.uses[0].file, box: PAGE.box },
        "colour-by-hand",
        "warning",
        `${hand} colours written by hand in ${colours.uses.length} files, though the project has tokens${known.length ? ` (${known.slice(0, 2).join(", ")})` : ""}`,
      ),
      at: ["code"],
      count: hand,
    });
  }
  const unchecked = [
    "a real screen reader: names and roles were read, not listened to",
    "menus, dialogs and errors that open on a press: nothing was pressed",
    ...(read.keys.complete ? [] : [`the keyboard after ${read.keys.stops} stops`]),
    ...(theme.both
      ? []
      : [
          `a ${theme.ground > 0.5 ? "dark" : "light"} theme: the page doesn't follow the system's (if it has a switch, audit it again with --storage)`,
        ]),
    ...(!fast
      ? [isUrl(target) ? "speed" : "speed: a file loads from the disk"]
      : notes.dev
        ? ["loading times and script size: this is a development server, run a production build"]
        : []),
    ...(notes.refused.size
      ? [`what comes from ${[...notes.refused].slice(0, 4).join(", ")}: the browser reaches only this machine`]
      : []),
    ...(notes.writes.size
      ? [`what depends on ${[...notes.writes].slice(0, 3).join(", ")}: refused, because it could change data`]
      : []),
    ...(src ? [] : ["colours written by hand in the code (--src)"]),
  ];
  return {
    findings,
    stops: read.keys.stops,
    themes: theme.both ? ["light", "dark"] : [theme.ground > 0.5 ? "light" : "dark"],
    ...(fast ? { speed: { development: notes.dev, ...fast.numbers } } : {}),
    ...(colours ? { colours } : {}),
    unchecked,
  };
}

const nameOf = (target) =>
  (isUrl(target)
    ? `${new URL(target).port || "80"}${new URL(target).pathname}${new URL(target).search}`
    : path.basename(target, path.extname(target))
  )
    .replace(/[^\w]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

export function describe(report) {
  const of = (area, level) => report.findings.filter((f) => f.area === area && f.level === level).length;
  const s = report.speed;
  const time = (who) => s?.[who] && `${who} ${seconds(s[who].lcp)}, blocked ${s[who].blocked}ms, jumps ${s[who].cls}`;
  const extra = {
    keyboard: `${report.stops} stops`,
    theme: report.themes.join(" and "),
    speed: s
      ? [
          s.development ? "development server, times don't count" : "",
          time("slow laptop"),
          time("phone"),
          `script ${kb(s.script)}`,
        ]
          .filter(Boolean)
          .join(" · ")
      : "not measured",
  };
  return [
    report.file,
    ...AREAS.map(
      (a) => `  ${a.padEnd(14)}${of(a, "error")} must, ${of(a, "warning")} should${extra[a] ? ` · ${extra[a]}` : ""}`,
    ),
    ...report.findings.map(
      (f) =>
        `  ${f.level === "error" ? "MUST" : "should"}  ${f.rule}: ${f.what} · ${f.selector}${f.box?.w && f.selector !== "html" ? ` at ${f.box.x},${f.box.y}` : ""}${f.count > 1 ? ` · ${f.count} places` : ""} (${f.at.join("; ")})`,
    ),
    ...report.unchecked.map((u) => `  not checked  ${u}`),
  ].join("\n");
}

async function main(argv) {
  const targets = [];
  const origins = [];
  let out = null;
  let storage = null;
  let src = null;
  let timed = true;
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out") out = path.resolve(argv[++i] ?? "");
    else if (argv[i] === "--storage") storage = path.resolve(argv[++i] ?? "");
    else if (argv[i] === "--src") src = path.resolve(argv[++i] ?? "");
    else if (argv[i] === "--allow-origin") origins.push(localUrl(argv[++i] ?? "").origin);
    else if (argv[i] === "--no-speed") timed = false;
    else if (argv[i] === "--json") json = true;
    else if (argv[i].startsWith("--")) throw new Error(`Unknown option ${argv[i]}`);
    else targets.push(isUrl(argv[i]) ? localUrl(argv[i]).href : path.resolve(argv[i]));
  }
  if (!targets.length || !out)
    throw new Error(
      "Usage: page-audit.mjs <http://localhost:… | page.html …> --out <folder> [--storage <state.json>] [--src <folder>] [--no-speed]",
    );
  for (const f of [...targets.filter((t) => !isUrl(t)), storage, src].filter(Boolean))
    fs.accessSync(f, fs.constants.R_OK);
  fs.mkdirSync(out, { recursive: true });
  const reports = await withBrowser(
    async (browser) => {
      const done = [];
      // one page at a time: they are timed
      for (const file of targets) {
        const report = {
          tool: "page-audit",
          version: VERSION,
          file,
          at: new Date().toISOString(),
          ...(await audit(browser, file, { out, storage, src, timed })),
        };
        fs.writeFileSync(path.join(out, `${nameOf(file)}.audit.json`), JSON.stringify(report, null, 2));
        done.push(report);
      }
      return done;
    },
    [...origins, ...targets.filter(isUrl)],
  );
  console.log(json ? JSON.stringify(reports) : reports.map(describe).join("\n\n"));
  return reports.some((r) => r.findings.some((f) => f.level === "error")) ? 1 : 0;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)))
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`Couldn't audit: ${e.message}`);
      process.exit(3);
    },
  );
