#!/usr/bin/env node
// Mockup check: measures a mockup before the owner sees it, in PIVOT's own Chromium (docs/pivot-skills-plan.md).
//
//   node mockup-check.mjs <mockup.html …> [--out <folder>] [--interactive [--minutes <1-10>]] [--accept "<rule>[ <selector>]: <reason>"] [--json]
//   node mockup-check.mjs <http://localhost:3000/page …> --out <folder> [--storage <state.json>] [--allow-origin <origin>]
//
// Each version is opened at five widths, from a wide desktop to a phone, on every page of a multi-page version, and read by
// mockup-probe.mjs: alignment, gaps, fit, borders, radius, contrast. Hover and keyboard focus are then forced on one of
// each kind of control to see whether anything changes; in an interactive version each kind is also clicked, to find
// the ones that do nothing.
//
// Errors are fixed, or accepted with a reason the owner reads. Warnings are for the agent to look at. What a script
// can't judge (whether it is good) stays with the agent and the owner: the screenshots in --out are for that.
//
// Writes <mockup>.check.json beside each file, with the sha256 of the page and of every local file it loaded:
// save_design_mockups takes only versions with a current report and no open error. When the browser can't start, the
// report says so and the version may be saved as not checked. Static versions run without scripts, as PIVOT shows them. The browser reaches no network (motion-qa.mjs' gate).
// A running page (pivot:review and the other job skills) is only looked at: on this machine, nothing pressed, and every
// request that could change data refused. --storage is a sign-in state the project's own tests already have (Playwright's
// storageState); its report goes to --out.
// Exit code: 0 no open errors, 1 open errors, 3 couldn't run (no Playwright or Chromium, a file that can't be read).
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  destinationPolicy,
  guardContext,
  isLocalAddress,
  launchOptions,
  loadPlaywright,
  originKey,
  startGate,
} from "./motion-qa.mjs";
import { probe } from "./mockup-probe.mjs";

export const VERSION = 1;
export const WIDTHS = {
  wide: { width: 1800, height: 1000 }, // a large laptop or a monitor: where a layout stops filling the screen
  desktop: { width: 1440, height: 900 },
  laptop: { width: 1280, height: 800 }, // where a list with a panel beside it runs out of room: walked here
  tablet: { width: 834, height: 1112 },
  phone: { width: 390, height: 844 },
};
const KINDS = 60; // kinds of control looked at per version
/** How far an interactive version is walked, all its pages together: every distinct control once, up to these limits. */
const WALK = { clicks: 120, ms: 60_000, alike: 6 }; // clicks and ms are per minute asked for (--minutes)
/** Findings that say the same thing about many controls: one line per version. */
const ONE_LINE = new Set(["touch-target", "does-nothing"]);
const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");
const still =
  "*:not(#a#b#c),*:not(#a#b#c)::before,*:not(#a#b#c)::after{transition:none!important;animation-duration:0s!important;animation-delay:0s!important;caret-color:transparent!important}";

/**
 * Marks the page's controls and says what each is. `kind` is its tag, classes, role and action; two controls of a kind
 * look alike, so states are read on the first one only. In the page.
 */
function markControls(max) {
  for (const old of document.querySelectorAll("[data-check-id]")) old.removeAttribute("data-check-id");
  const found = [];
  for (const el of document.querySelectorAll(
    "button, a[href], select, [role=button], [role=tab], [role=menuitem], [role=option], summary, [data-act], .btn",
  )) {
    if (el.closest(".pv-bar, [data-mockup-note], [disabled], [aria-disabled=true]")) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.right <= 0 || r.bottom + scrollY <= 0) continue;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const on = el.matches(
      "[aria-current]:not([aria-current=false]), [aria-selected=true], [aria-pressed=true], .on, .active, .selected, .cur, .current",
    );
    const act = (el.dataset.act ?? "").split(":")[0];
    const kind = [el.tagName, [...el.classList].sort().join("."), el.getAttribute("role") ?? "", act].join("|");
    const name = (el.getAttribute("aria-label") || el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 40);
    const id = String(found.length);
    el.setAttribute("data-check-id", id);
    const cls = [...el.classList].slice(0, 2).join(".");
    found.push({
      id,
      on,
      kind,
      name,
      tag: el.tagName,
      leaves: el.tagName === "A" && !(el.getAttribute("href") ?? "#").startsWith("#"),
      selector: el.tagName.toLowerCase() + (cls ? `.${cls}` : ""),
      box: { x: Math.round(r.left), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) },
    });
    if (found.length >= max) break;
  }
  return found;
}

/** Where each table's columns start, by their headings. In the page. */
function columns() {
  return [...document.querySelectorAll("table")]
    .filter((t) => t.checkVisibility())
    .map((t) =>
      [...t.querySelectorAll("thead th")].map((th) => [
        th.innerText.trim(),
        Math.round(th.getBoundingClientRect().left),
      ]),
    )
    .filter((t) => t.length > 1);
}

/**
 * Marks what the pointer is also over when it is on a control: the boxes around it, as long as they hold few other
 * controls (a pill around a link and its menu, not a whole row or toolbar). Returns how many. In the page.
 */
function markAround(id) {
  let n = 0;
  let el = document.querySelector(`[data-check-id="${id}"]`)?.parentElement;
  for (; el && el !== document.body && n < 3; el = el.parentElement) {
    if (el.querySelectorAll("button, a[href], select, [role=button], [role=tab]").length > 3) break;
    el.setAttribute("data-check-around", `${id}-${n++}`);
  }
  return n;
}

/** How a control and what is inside and around it look, as one string. In the page. */
function look(id) {
  const el = document.querySelector(`[data-check-id="${id}"]`);
  if (!el) return "";
  const props = [
    "color",
    "backgroundColor",
    "backgroundImage",
    "borderTopColor",
    "borderBottomColor",
    "borderTopWidth",
    "boxShadow",
    "outlineStyle",
    "outlineColor",
    "outlineWidth",
    "opacity",
    "transform",
    "translate",
    "scale",
    "textDecorationLine",
    "filter",
    "fill",
    "stroke",
    "visibility",
    "display",
  ];
  const read = (e, pseudo) => {
    const c = getComputedStyle(e, pseudo);
    return props.map((p) => (p.startsWith("outline") && c.outlineStyle === "none" ? "" : c[p])).join(";");
  };
  const near = [el, el.parentElement, ...[...el.querySelectorAll("*")].slice(0, 12)];
  return near.flatMap((e) => [read(e), read(e, "::before"), read(e, "::after")]).join("|");
}

/** Everything drawn on the page now, cheaply: text, sizes and states. A click that changes none of it did nothing. In the page. */
function scene() {
  const parts = [scrollY, location.hash, document.activeElement?.tagName === "INPUT"];
  for (const el of document.body.querySelectorAll("*")) {
    if (!el.checkVisibility()) continue;
    const r = el.getBoundingClientRect();
    const c = getComputedStyle(el);
    parts.push(
      el.tagName,
      r.width | 0,
      r.height | 0,
      r.left | 0,
      r.top | 0,
      c.backgroundColor,
      c.color,
      c.opacity,
      c.transform,
      el.childElementCount ? "" : el.textContent,
    );
  }
  return parts.join(",");
}

/** Whether the page answers with motion: read before the check stills it. In the page. */
function motionOf() {
  const seconds = (v) =>
    Math.max(0, ...v.split(",").map((t) => parseFloat(t) * (t.trim().endsWith("ms") ? 0.001 : 1) || 0));
  const controls = [
    ...document.querySelectorAll("button, a[href], select, summary, [role=button], [role=tab], .btn"),
  ].filter((el) => !el.closest(".pv-bar, [data-mockup-note], [disabled]") && el.checkVisibility());
  const eased = controls.filter((el) => seconds(getComputedStyle(el).transitionDuration) > 0.03).length;
  let reduced = false;
  let moving = 0;
  const walk = (rules) => {
    for (const r of rules) {
      if (r.media && /prefers-reduced-motion/.test(r.media.mediaText)) reduced = true;
      // colour that eases bothers nobody; something that travels, grows or loops does
      const travels =
        /all|transform|translate|scale|rotate|width|height|top|left|right|bottom|margin|padding|grid|inset/;
      if (r.style && seconds(r.style.animationDuration || "0s") > 0.03) moving++;
      else if (
        r.style &&
        seconds(r.style.transitionDuration || "0s") > 0.03 &&
        travels.test(r.style.transitionProperty || "all")
      )
        moving++;
      if (r.cssRules) walk(r.cssRules);
    }
  };
  for (const sheet of document.styleSheets)
    try {
      walk(sheet.cssRules);
    } catch {
      // a sheet the page can't read
    }
  return { controls: controls.length, eased, reduced, moving };
}

/** Plays those presses again at full motion, and says when what stays behind jumps to its new width instead of moving. */
async function watchShifts(browser, file, shifts, n) {
  const findings = [];
  await Promise.all(
    shifts.map(async ({ steps, k }) => {
      const context = await browser.newContext({ viewport: WIDTHS.desktop, reducedMotion: "no-preference" });
      try {
        await guardContext(context);
        const page = await context.newPage();
        page.setDefaultTimeout(5000);
        await page.goto(pathToFileURL(file).href, { waitUntil: "load" });
        if (n)
          await page.evaluate((i) => (document.querySelectorAll(".pv-bar input[type=radio]")[i].checked = true), n);
        const find = async (s) =>
          (await page.evaluate(markControls, 400)).find((c) => c.kind === s.kind && c.name === s.name);
        for (const s of steps) {
          const c = await find(s);
          if (!c) return;
          await page.locator(`[data-check-id="${c.id}"]`).click({ timeout: 1500 });
          await page.waitForTimeout(500);
        }
        const watch = async (control, c) => {
          await page.mouse.move(0, 0);
          await page.waitForTimeout(200);
          const looks = await page.evaluate(buttonLooks);
          await page.evaluate(watchWidths);
          await page.locator(`[data-check-id="${c.id}"]`).click({ timeout: 1500 });
          const { jump, flash } = await page.evaluate(() => window.__widths);
          await page.mouse.move(0, 0);
          await page.waitForTimeout(200);
          const now = await page.evaluate(buttonLooks);
          const changed = Object.keys(looks).find((n) => n !== c.name && looks[n] && now[n] && looks[n] !== now[n]);
          if (changed)
            findings.push(
              finding(
                control,
                "button-recolours",
                "error",
                `"${changed}" changes colour though nobody touched it: choose its look once, with everything open`,
                "desktop",
              ),
            );
          if (flash)
            findings.push(
              finding(
                control,
                "flash",
                "error",
                `what was already there blinks ("${flash.first}" and ${flash.words - 1} more go pale and come back): don't draw it again`,
                "desktop",
              ),
            );
          if (!jump) return;
          const what = `${jump.what} jumps from ${jump.from} to ${jump.to}px in one frame: let it move with what opens or closes`;
          findings.push(finding(control, "layout-jump", "error", what, "desktop"));
        };
        const names = async () => new Set((await page.evaluate(markControls, 400)).map((c) => `${c.kind}|${c.name}`));
        const c = await find(k);
        if (!c) return;
        const before = await names();
        await watch(k, c);
        // what opened is closed again: leaving is where the jump usually is
        const close = (await page.evaluate(markControls, 400)).find(
          (o) => /close|dismiss|hide|collapse/i.test(o.name) && !before.has(`${o.kind}|${o.name}`),
        );
        if (close) await watch(close, close);
      } catch {
        // it can't be pressed at this width
      } finally {
        await context.close();
      }
    }),
  );
  return findings;
}

const finding = (k, rule, level, what, at) => ({
  rule,
  level,
  what: k.name ? `"${k.name}": ${what}` : what,
  selector: k.selector,
  box: k.box,
  at,
});

/** One text field of each kind, marked, with whether it draws a border itself or sits in a box that does. In the page. */
function markFields() {
  for (const old of document.querySelectorAll("[data-check-id]")) old.removeAttribute("data-check-id");
  const bordered = (el) => {
    const c = getComputedStyle(el);
    return parseFloat(c.borderTopWidth) > 0 && c.borderTopStyle !== "none" && c.borderTopColor !== "rgba(0, 0, 0, 0)";
  };
  const kinds = new Map();
  for (const el of document.querySelectorAll("input, textarea")) {
    if (el.closest(".pv-bar, [data-mockup-note], [disabled]") || !el.checkVisibility({ opacityProperty: true }))
      continue;
    if (/^(hidden|checkbox|radio|range|file|color|button|submit|reset)$/.test(el.type)) continue;
    // the boxes around it are part of the kind: a bare input looks different in a form, a toolbar and a dialog
    const kind = (x) => (x ? `${x.tagName}.${[...x.classList].sort().join(".")}` : "");
    const key = [el, el.parentElement, el.parentElement?.parentElement].map(kind).join("<");
    if (kinds.has(key)) continue;
    const id = `f${kinds.size}`;
    el.setAttribute("data-check-id", id);
    const r = el.getBoundingClientRect();
    // the box drawn around an icon and a bare input: no taller than a field, so not a card
    const around = [el.parentElement, el.parentElement?.parentElement].find(
      (x) => x && bordered(x) && x.getBoundingClientRect().height <= Math.max(64, r.height + 24),
    );
    kinds.set(key, {
      id,
      key,
      name: el.getAttribute("aria-label") || el.labels?.[0]?.innerText.trim() || el.placeholder || "",
      selector: el.tagName.toLowerCase() + (el.id ? `#${el.id}` : ""),
      box: { x: Math.round(r.left), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) },
      bordered: bordered(el),
      boxed: !bordered(el) && !!around,
    });
  }
  return [...kinds.values()].slice(0, 12);
}

/** Fields in use: a ring that stands off a border draws two lines around the same box. */
async function readFields(page, at, known = new Set()) {
  const findings = [];
  const fields = (await page.evaluate(markFields)).filter((f) => (f.bordered || f.boxed) && !known.has(f.key));
  if (!fields.length) return findings;
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
    for (const f of fields) {
      known.add(f.key);
      const q = { nodeId: root.nodeId, selector: `[data-check-id="${f.id}"]` };
      const { nodeId } = await cdp.send("DOM.querySelector", q);
      if (!nodeId) continue;
      await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["focus", "focus-visible"] });
      const ring = await page.evaluate((id) => {
        const c = getComputedStyle(document.querySelector(`[data-check-id="${id}"]`));
        return c.outlineStyle === "none" || c.outlineColor === "rgba(0, 0, 0, 0)"
          ? null
          : [parseFloat(c.outlineWidth), parseFloat(c.outlineOffset)];
      }, f.id);
      await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] });
      if (ring && ring[0] >= 1 && (f.boxed || ring[1] >= 1)) {
        const second = f.boxed
          ? "the border of its box, and a ring inside it"
          : `its border, and a ring ${ring[1]}px away`;
        findings.push(finding(f, "double-focus", "error", `in use it has two edges: ${second}`, at));
      }
    }
  } finally {
    await cdp.detach().catch(() => {});
  }
  return findings;
}

/** Every named button and its colours, to see whether one changes that nobody touched. In the page. */
function buttonLooks() {
  const looks = {};
  for (const el of document.querySelectorAll("main button, main a.btn, header button")) {
    const name = (el.getAttribute("aria-label") || el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 40);
    const tied =
      "tr, li, [role=row], [role=option], [aria-pressed], [aria-current], [aria-selected], [aria-expanded], .on, :disabled";
    if (!name || el.closest(".pv-bar, dialog, aside, [data-mockup-note]") || el.closest(tied) || !el.checkVisibility())
      continue;
    const c = getComputedStyle(el);
    looks[name] = name in looks ? null : `${c.backgroundColor} ${c.borderTopColor}`; // two of a name: can't tell which
  }
  return looks;
}

/** The big things on the screen, by how they are drawn: a press that adds or takes one away moves the rest. In the page. */
function bigThings() {
  return [...document.querySelectorAll("body *")]
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width >= 240 && r.height >= 240 && !el.closest(".pv-bar") && el.checkVisibility();
    })
    .map((el) => `${el.tagName}.${el.id || el.classList[0] || ""}`)
    .sort()
    .join();
}

/**
 * Watches a press for a moment, frame by frame: how wide everything big is, and how clearly each word in it shows. A
 * word that was plain, went pale and came back is a flash: usually a list drawn again when nothing in it changed. In
 * the page.
 */
function watchWidths() {
  const list = [...document.querySelectorAll("table, main, section, article, form, ul, ol, main div")].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width >= 240 && r.height >= 120 && !el.closest(".pv-bar") && el.checkVisibility();
  });
  const seen = list.slice(0, 60).map((el) => ({ el, w: [el.getBoundingClientRect().width] }));
  // another page fades in as a whole, and may name some of the same things: that is no blink
  const title = () => [...document.querySelectorAll("main h1")].find((h) => h.checkVisibility())?.textContent;
  const page = title();
  const words = new Map(); // text and which one of its kind → [clearest so far, palest since, now]
  const clear = (el) => {
    let o = 1;
    for (let e = el; e && e !== document.body; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
    return o;
  };
  const read = () => {
    const count = {};
    const now = new Set();
    for (const el of document.querySelectorAll("main td, main th, main li, main h1, main h2, main h3, main p")) {
      if (now.size >= 120) break;
      const text = el.textContent.trim().slice(0, 40);
      if (!text || !el.checkVisibility() || el.closest("dialog, aside, [role=dialog], [role=status], [role=alert]"))
        continue;
      const key = `${text}#${(count[text] = (count[text] ?? 0) + 1)}`;
      const o = clear(el);
      const w = words.get(key) ?? { top: 0, dip: 1, last: o };
      if (o > 0.85 && w.dip === 1) w.top = o;
      if (w.top) w.dip = Math.min(w.dip, o);
      w.last = o;
      words.set(key, w);
      now.add(key);
    }
  };
  const began = performance.now();
  window.__widths = new Promise((done) => {
    const frame = () => {
      for (const s of seen) s.w.push(s.el.getBoundingClientRect().width);
      read();
      if (performance.now() - began < 900) return requestAnimationFrame(frame);
      const worst = seen
        .filter((s) => s.el.isConnected && s.el.checkVisibility())
        .map(({ el, w }) => {
          const steps = w.slice(1).map((x, i) => Math.abs(x - w[i]));
          return { el, all: Math.abs(w.at(-1) - w[0]), step: Math.max(...steps), from: w[0], to: w.at(-1) };
        })
        .filter((x) => x.all > 80 && x.step > x.all * 0.6)
        .sort((a, b) => b.all - a.all)[0];
      const blinked = [...words].filter(([, w]) => w.top && w.dip < 0.5 && w.last > 0.85).map(([t]) => t.split("#")[0]);
      done({
        flash: blinked.length >= 3 && title() === page ? { words: blinked.length, first: blinked[0] } : null,
        jump: worst && {
          from: Math.round(worst.from),
          to: Math.round(worst.to),
          what:
            worst.el.tagName.toLowerCase() +
            (worst.el.id ? `#${worst.el.id}` : worst.el.classList[0] ? `.${worst.el.classList[0]}` : ""),
        },
      });
    };
    requestAnimationFrame(frame);
  });
}

/** Forces hover and keyboard focus on one of each kind of control not read yet, and compares it with its rest state. */
async function readStates(page, controls, known, at) {
  const findings = [];
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
    for (const k of controls) {
      if (k.on || known.has(k.kind) || known.size >= KINDS) continue;
      known.add(k.kind);
      const { nodeId } = await cdp.send("DOM.querySelector", {
        nodeId: root.nodeId,
        selector: `[data-check-id="${k.id}"]`,
      });
      if (!nodeId) continue;
      const around = [];
      for (let i = 0, n = await page.evaluate(markAround, k.id); i < n; i++) {
        const q = { nodeId: root.nodeId, selector: `[data-check-around="${k.id}-${i}"]` };
        const found = (await cdp.send("DOM.querySelector", q)).nodeId;
        if (found) around.push(found);
      }
      const rest = await page.evaluate(look, k.id);
      const still = await page.evaluate(onFill, k.id);
      let over = null;
      const forced = async (states) => {
        // the pointer is over the boxes around a control too; focus is the control's own (and :focus-within's)
        const nodes = states.includes("hover") ? [nodeId, ...around] : [nodeId];
        for (const n of nodes) await cdp.send("CSS.forcePseudoState", { nodeId: n, forcedPseudoClasses: states });
        const now = await page.evaluate(look, k.id);
        if (states.includes("hover")) over = await page.evaluate(onFill, k.id);
        for (const n of nodes) await cdp.send("CSS.forcePseudoState", { nodeId: n, forcedPseudoClasses: [] });
        return now;
      };
      if ((await forced(["hover"])) === rest)
        findings.push(finding(k, "no-hover", "error", "looks the same under the pointer", at));
      // text too faint at rest is the probe's to say
      else if (over && still && still.ratio >= still.need && over.ratio < over.need)
        findings.push(
          finding(
            k,
            "hover-contrast",
            "error",
            `under the pointer its text falls from ${still.ratio.toFixed(2)}:1 to ${over.ratio.toFixed(2)}:1, needs ${over.need}:1`,
            at,
          ),
        );
      if ((await forced(["focus", "focus-visible"])) === rest)
        findings.push(finding(k, "no-focus", "error", "looks the same with keyboard focus", at));
    }
  } finally {
    await cdp.detach().catch(() => {});
  }
  return findings;
}

/** The contrast of a filled control's words on its own fill, and what they need; null when it has no fill. In the page. */
function onFill(id) {
  const el = document.querySelector(`[data-check-id="${id}"]`);
  if (!el || !el.innerText?.trim()) return null;
  const holder = [el, ...el.querySelectorAll("*")].find((n) =>
    [...n.childNodes].some((c) => c.nodeType === 3 && c.data.trim()),
  );
  const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgba = (c) => {
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = c;
    pen.fillRect(0, 0, 1, 1);
    return [...pen.getImageData(0, 0, 1, 1).data];
  };
  const cs = getComputedStyle(holder ?? el);
  const [fill, ink] = [rgba(getComputedStyle(el).backgroundColor), rgba(cs.color)];
  if (fill[3] < 255 || ink[3] < 255 || getComputedStyle(el).backgroundImage !== "none") return null;
  const lum = ([r, g, b]) =>
    [r, g, b]
      .map((v) => (v /= 255) && (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [hi, lo] = [lum(fill), lum(ink)].sort((a, b) => b - a);
  const size = parseFloat(cs.fontSize);
  return { ratio: (hi + 0.05) / (lo + 0.05), need: size >= 24 || (size >= 18.66 && +cs.fontWeight >= 700) ? 3 : 4.5 };
}

/** A text field in an open dialog or form, and the choices beside it that shouldn't empty it. Marks them. In the page. */
function markTyping() {
  const seen = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  for (const scope of document.querySelectorAll("dialog[open], [role=dialog], form")) {
    if (!seen(scope) || scope.closest(".pv-bar, [data-mockup-note]")) continue;
    const field = [...scope.querySelectorAll("textarea, input:not([type]), input[type=text]")].find(
      (f) => seen(f) && !f.disabled && !f.readOnly && !f.value && !/numeric|decimal/.test(f.inputMode),
    );
    if (!field) continue;
    const kinds = new Set();
    const choices = [...scope.querySelectorAll("button, [role=radio], [role=checkbox], [role=switch], label")].filter(
      (b) => {
        const name = (b.getAttribute("aria-label") || b.innerText || "").trim();
        if (!seen(b) || b.contains(field) || b.htmlFor === field.id || b.closest("footer, [disabled]")) return false;
        if (b.type === "submit" && b.form && b.closest("form") === scope && !b.dataset.act) return false;
        if (/close|cancel|clear|reset|remove|delete|discard|save|send|submit|back|undo|done/i.test(name) || !name)
          return false;
        if (
          b.matches("[aria-haspopup], [aria-expanded]") ||
          (b.tagName === "LABEL" && !b.control?.matches("[type=radio], [type=checkbox]"))
        )
          return false;
        const kind = `${b.tagName}.${[...b.classList].join(".")}.${(b.dataset.act ?? "").split(":")[0]}`;
        return !kinds.has(kind) && kinds.add(kind);
      },
    );
    if (!choices.length) continue;
    field.setAttribute("data-check-typing", "field");
    choices.slice(0, 3).forEach((b, i) => b.setAttribute("data-check-typing", String(i)));
    const r = field.getBoundingClientRect();
    return {
      choices: Math.min(choices.length, 3),
      id: field.id,
      key: `${field.id}|${field.name}|${field.className}`,
      name: field.getAttribute("aria-label") || field.labels?.[0]?.innerText.trim() || field.placeholder || "",
      selector: field.tagName.toLowerCase() + (field.id ? `#${field.id}` : ""),
      box: { x: Math.round(r.left), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) },
    };
  }
  return null;
}

/** Types in a form that just opened, then makes a choice in it: the words must still be in their field. */
async function readTyping(page, done, at) {
  const f = await page.evaluate(markTyping);
  if (!f || done.has(f.key) || done.size >= 8) return [];
  done.add(f.key);
  // held by themselves: a screen that is drawn again drops the marks
  const field = await page.$('[data-check-typing="field"]');
  const choices = await Promise.all(Array.from({ length: f.choices }, (_, i) => page.$(`[data-check-typing="${i}"]`)));
  const value = () =>
    field.evaluate((e, id) => {
      const now = e.isConnected ? e : id && document.getElementById(id);
      return now && now.checkVisibility() ? now.value : null;
    }, f.id);
  await field.type("words", { timeout: 1500 });
  const got = await value();
  if (got !== null && got !== "words")
    return [finding(f, "typed-lost", "error", `five letters typed into it leave "${got}"`, at)];
  for (const choice of choices) {
    const name = await choice?.evaluate((e) => e.isConnected && e.innerText.replace(/\s+/g, " ").trim().slice(0, 30));
    if (!name) continue;
    await choice.click({ timeout: 800 });
    await page.waitForTimeout(80);
    const left = await value();
    if (left === null) break; // its form closed, or the choice took the field away
    if (left === "")
      return [finding(f, "typed-lost", "error", `what was typed in it is gone after choosing "${name}" beside it`, at)];
  }
  return [];
}

/** What is on the screen once it stops changing: a page may leave before the next one is there. Half a second at most. */
async function settled(page) {
  let last = await page.evaluate(scene);
  for (let same = 0, i = 0; same < 2 && i < 12; i++) {
    await page.waitForTimeout(40);
    const now = await page.evaluate(scene);
    same = now === last ? same + 1 : 0;
    last = now;
  }
  return last;
}

/**
 * Walks an interactive version: presses each distinct control once and measures every new screen, menu and dialog that
 * opens, and the controls found there in turn. `open` brings the version back to its first screen.
 */
async function walk(page, open, at, { clicks: most, ms }) {
  const findings = [];
  const shifts = new Map(); // presses that add or take away something big, one of each kind
  const known = new Set();
  const pressed = new Map(); // kind → names already pressed
  const scenes = new Set();
  const typed = new Set(); // fields already typed in
  const focused = new Set(); // kinds of field already seen in use
  const until = Date.now() + ms;
  const left = new Set(); // what the time or the clicks didn't reach, in the user's words
  let clicks = 0;
  const press = async (step) => {
    const k = (await page.evaluate(markControls, 400)).find((c) => c.kind === step.kind && c.name === step.name);
    if (!k) return false;
    await page.locator(`[data-check-id="${k.id}"]`).click({ timeout: 800 });
    await page.waitForTimeout(80);
    await page.mouse.move(0, 0);
    return true;
  };
  const replay = async (steps) => {
    await open();
    for (const step of steps) if (!(await press(step).catch(() => false))) return false;
    return true;
  };
  const queue = [[]];
  while (queue.length && clicks < most && Date.now() < until) {
    const steps = queue.shift();
    if (!(await replay(steps))) continue;
    const trail = steps.map((s) => s.name || s.kind.split("|")[1]).join('" › "');
    const where = steps.length ? `${at}, after "${trail}"` : at;
    let before = steps.length ? await settled(page) : await page.evaluate(scene);
    scenes.add(before);
    const controls = await page.evaluate(markControls, 400);
    findings.push(...(await readStates(page, controls, known, where)));
    const tables = await page.evaluate(columns);
    const big = await page.evaluate(bigThings);
    for (const k of controls) {
      if (k.leaves || k.tag === "SELECT") continue;
      const names = pressed.get(k.kind) ?? new Set();
      if (names.has(k.name) || names.size >= WALK.alike) continue;
      if (clicks >= most || Date.now() > until) {
        left.add([trail, k.name || k.kind.split("|")[1]].filter(Boolean).join('" › "'));
        continue;
      }
      pressed.set(k.kind, names.add(k.name));
      clicks++;
      if (!(await press(k).catch(() => false))) {
        if (!(await replay(steps))) break; // covered by something else: the screenshot shows what
        continue;
      }
      let after = await page.evaluate(scene).catch(() => null);
      if (after !== before && after !== null) after = await settled(page).catch(() => null);
      // what closes may leave a moment later, once it has faded
      if (!shifts.has(k.kind) && /close|dismiss|hide|collapse|back|cancel/i.test(k.name))
        await page.waitForTimeout(350);
      if (!shifts.has(k.kind) && shifts.size < 8 && (await page.evaluate(bigThings).catch(() => big)) !== big)
        shifts.set(k.kind, { steps, k });
      if (after === before) {
        if (!k.on) findings.push(finding(k, "does-nothing", "warning", "a click changes nothing on the screen", where));
        continue;
      }
      if (after !== null && !scenes.has(after)) {
        scenes.add(after);
        queue.push([...steps, { kind: k.kind, name: k.name }]);
        // measured while it is open: the clicks may run out before this screen's own turn comes
        const opened = `${at}, after "${[trail, k.name || k.kind.split("|")[1]].filter(Boolean).join('" › "')}"`;
        findings.push(...(await page.evaluate(probe, {}).catch(() => [])).map((f) => ({ ...f, at: opened })));
        // the same table under another filter or tab keeps its columns where they were
        for (const t of await page.evaluate(columns).catch(() => [])) {
          const was = tables.find((o) => o.length === t.length && o.every(([h], i) => h === t[i][0]));
          if (!was || was[0][1] !== t[0][1]) continue;
          const moved = t.map(([h, x], i) => [h || "the last", Math.abs(x - was[i][1])]).filter(([, d]) => d > 3);
          if (moved.length) {
            const list = moved.slice(0, 3).map(([h, d]) => `${h} by ${d}px`);
            findings.push(
              finding(k, "columns-jump", "warning", `it moves the table's columns (${list.join(", ")})`, where),
            );
          }
        }
        findings.push(...(await readFields(page, opened, focused).catch(() => [])));
        findings.push(...(await readTyping(page, typed, opened).catch(() => []))); // last: it changes the screen
      }
      if (!(await replay(steps))) break;
      before = await page.evaluate(scene);
    }
  }
  for (const steps of queue) left.add(steps.map((s) => s.name || s.kind.split("|")[1]).join('" › "'));
  return { findings, clicks, screens: scenes.size, left: [...left], shifts: [...shifts.values()] };
}

/** The same thing found on several elements, widths or pages is one finding with a count. */
export function group(findings) {
  const groups = new Map();
  for (const f of findings) {
    const key = `${f.rule}|${f.level}` + (ONE_LINE.has(f.rule) ? "" : `|${f.selector.replace(/#[\w-]+/g, "#")}`);
    const g = groups.get(key);
    if (g) {
      g.count++;
      if (!g.at.includes(f.at)) g.at.push(f.at);
    } else
      groups.set(key, {
        rule: f.rule,
        level: f.level,
        what: f.what,
        selector: f.selector,
        box: f.box,
        at: [f.at],
        count: 1,
      });
  }
  return [...groups.values()].sort((a, b) => (a.level === b.level ? b.count - a.count : a.level === "error" ? -1 : 1));
}

/** The sha256 of the page and of the files in its folder it loaded, by their path from it. */
function hashes(file, loaded) {
  const dir = path.dirname(file);
  const files = { [path.basename(file)]: sha256(fs.readFileSync(file)) };
  for (const f of loaded) {
    const name = path.relative(dir, f);
    if (name && !name.startsWith("..") && !path.isAbsolute(name) && fs.existsSync(f))
      files[name] = sha256(fs.readFileSync(f));
  }
  return files;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const isUrl = (target) => /^https?:\/\//i.test(target);

/** A page this check may open: on this machine, named by a loopback address or localhost. */
export function localUrl(target) {
  const u = new URL(target);
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host === "::1" || /^127\./.test(host)) return u;
  throw new Error(
    `${u.origin} isn't on this machine${isLocalAddress(host) ? " (another address of the network)" : ""}: run the project locally and give its localhost address`,
  );
}

/** Opens one mockup, or one running page, at every width and page, and returns its grouped findings. */
export async function checkFile(browser, file, { interactive = false, minutes = 1, out = null, storage = null } = {}) {
  const live = isUrl(file);
  const findings = [];
  const shots = [];
  let walked = { clicks: 0, screens: 0, complete: true, left: [], ms: 0 };
  const most = { clicks: WALK.clicks * minutes, ms: WALK.ms * minutes };
  const loaded = new Set();
  const name = live ? slug(file) : path.basename(file, path.extname(file));
  for (const [width, viewport] of Object.entries(WIDTHS)) {
    const context = await browser.newContext({
      viewport,
      javaScriptEnabled: interactive || live,
      reducedMotion: "reduce",
      ...(live ? { bypassCSP: true, ...(storage ? { storageState: storage } : {}) } : {}),
    });
    try {
      await guardContext(context);
      // the gate can't see a method inside TLS: refuse writes here too
      if (live) await context.route("**/*", (r) => (SAFE_METHODS.has(r.request().method()) ? r.continue() : r.abort()));
      const page = await context.newPage();
      page.setDefaultTimeout(15_000);
      page.on("request", (r) => r.url().startsWith("file:") && loaded.add(fileURLToPath(r.url().split(/[?#]/)[0])));
      let moves = null;
      const open = async (n) => {
        await page.goto(live ? file : pathToFileURL(file).href, { waitUntil: "load" });
        if (live) await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});
        await page.evaluate(() => document.fonts.ready.then(() => true)).catch(() => {});
        // as most people see it: the rest of the check asks for reduced motion
        await page.emulateMedia({ reducedMotion: "no-preference" });
        moves = await page.evaluate(motionOf);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.evaluate((css) => {
          document.head.append(Object.assign(document.createElement("style"), { textContent: css }));
        }, still);
        if (interactive) await page.waitForTimeout(150);
        // the page bar's radios (multi-page.html) are set as a click on their label would
        if (n)
          await page.evaluate((i) => (document.querySelectorAll(".pv-bar input[type=radio]")[i].checked = true), n);
      };
      await open(0);
      const pages = Math.max(1, await page.locator(".pv-bar input[type=radio]").count());
      for (let n = 0; n < pages; n++) {
        if (n) await open(n);
        const at = pages > 1 ? `${width}, page ${n + 1}` : width;
        const found = await page.evaluate(probe, { phone: width === "phone" });
        if (out) {
          const shot = path.join(out, `${name}-${width}${pages > 1 ? `-p${n + 1}` : ""}.png`);
          await page.screenshot({ path: shot, fullPage: true });
          shots.push(shot);
        }
        // states and motion don't depend on the width: read on the desktop only
        if (width === "desktop") {
          const all = { selector: "body", box: { x: 0, y: 0, w: viewport.width, h: viewport.height }, name: "" };
          if (n === 0 && moves.controls >= 3 && moves.eased < moves.controls / 2)
            findings.push(
              finding(
                all,
                "no-motion",
                "error",
                `${moves.controls - moves.eased} of ${moves.controls} controls snap: nothing eases on hover or press`,
                at,
              ),
            );
          if (n === 0 && moves.moving && !moves.reduced)
            findings.push(
              finding(all, "no-reduced-motion", "error", "it moves, with no prefers-reduced-motion rule", at),
            );
          if (!interactive) {
            const controls = await page.evaluate(markControls, 400);
            findings.push(...(await readStates(page, controls, new Set(), at)));
          }
          findings.push(...(await readFields(page, at)));
        }
        if (width === "laptop") {
          if (interactive) {
            // each page gets an even share of what is left, so the last page is looked at as well as the first
            const left = pages - n;
            const share = { clicks: Math.ceil((most.clicks - walked.clicks) / left), ms: (most.ms - walked.ms) / left };
            const began = Date.now();
            const { findings: more, shifts, ...rest } = await walk(page, () => open(n), at, share);
            findings.push(...more, ...(await watchShifts(browser, file, shifts, n)));
            walked = {
              clicks: walked.clicks + rest.clicks,
              screens: walked.screens + rest.screens,
              complete: walked.complete && !rest.left.length,
              left: [...walked.left, ...rest.left],
              ms: walked.ms + Date.now() - began,
            };
          }
        }
        findings.push(...found.map((f) => ({ ...f, at })));
      }
    } finally {
      await context.close();
    }
  }
  return {
    ...(live ? {} : { files: hashes(file, loaded) }),
    findings: group(findings),
    shots,
    ...(interactive ? { walked } : {}),
  };
}

/** Starts the browser behind a gate that lets only `origins` through (none for a mockup), and hands it to `run`. */
export async function withBrowser(run, origins = []) {
  const { chromium } = loadPlaywright();
  const gate = await startGate({
    decide: destinationPolicy({ allowed: origins.map(originKey) }),
    blocked: new Set(),
    blockedWrites: new Set(),
  });
  try {
    const browser = await chromium.launch(launchOptions(gate.server));
    try {
      return await run(browser);
    } finally {
      await browser.close();
    }
  } finally {
    await gate.close();
  }
}

/** A page's address as a file name. */
const slug = (url) => {
  const u = new URL(url);
  return `${u.port || "80"}${u.pathname}${u.search}`
    .replace(/[^\w]+/g, "-")
    .replace(/-+$/, "")
    .slice(0, 80);
};

export const reportFile = (file, out = null) =>
  isUrl(file) ? path.join(out, `${slug(file)}.check.json`) : `${file}.check.json`;

/** An unfinished walk isn't a pass: it says what nobody has looked at. */
const unfinished = ({ clicks, screens, left }) =>
  `  NOT FINISHED  time ran out after ${clicks} presses and ${screens} screens; ${left.length} more were never tried: ${left
    .slice(0, 8)
    .map((n) => `"${n}"`)
    .join(
      ", ",
    )}${left.length > 8 ? "…" : ""}. Run it again with --minutes 3 (10 at most), or try these by hand and say so`;

export function describe(report) {
  const open = report.findings.filter((f) => f.level === "error" && !f.accepted);
  const line = (f) =>
    `  ${f.level === "error" ? (f.accepted ? "accepted" : "ERROR") : "look"}  ${f.rule}: ${f.what} · ${f.selector} at ${f.box.x},${f.box.y}${f.count > 1 ? ` · ${f.count} places` : ""} (${f.at.slice(0, 3).join("; ")}${f.at.length > 3 ? "…" : ""})${f.accepted ? ` · ${f.accepted}` : ""}`;
  return [
    `${isUrl(report.file) ? report.file : path.basename(report.file)}: ${open.length} open error${open.length === 1 ? "" : "s"}, ${report.findings.filter((f) => f.level === "warning").length} to look at`,
    ...(report.walked && !report.walked.complete ? [unfinished(report.walked)] : []),
    ...report.findings.map(line),
  ].join("\n");
}

async function main(argv) {
  const files = [];
  const accept = [];
  let out = null;
  let interactive = false;
  let minutes = 1;
  let json = false;
  let storage = null;
  const origins = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out") out = path.resolve(argv[++i] ?? "");
    else if (argv[i] === "--accept") accept.push(argv[++i] ?? "");
    else if (argv[i] === "--interactive") interactive = true;
    else if (argv[i] === "--minutes") {
      minutes = Number(argv[++i]);
      if (!(minutes >= 1 && minutes <= 10)) throw new Error("--minutes takes 1 to 10");
    } else if (argv[i] === "--json") json = true;
    else if (argv[i] === "--storage") storage = path.resolve(argv[++i] ?? "");
    else if (argv[i] === "--allow-origin") origins.push(localUrl(argv[++i] ?? "").origin);
    else if (argv[i].startsWith("--")) throw new Error(`Unknown option ${argv[i]}`);
    else files.push(isUrl(argv[i]) ? localUrl(argv[i]).href : path.resolve(argv[i]));
  }
  if (!files.length)
    throw new Error(
      'Usage: mockup-check.mjs <mockup.html …> [--out <folder>] [--interactive] [--accept "<rule>: <reason>"]',
    );
  const reasons = accept.map((a) => {
    const m = /^([a-z-]+)(?:\s+([^:]+))?:\s*(\S.{4,})$/.exec(a);
    if (!m) throw new Error(`--accept needs "<rule>: <reason>" or "<rule> <selector>: <reason>", got "${a}"`);
    return { rule: m[1], selector: m[2]?.trim(), reason: m[3] };
  });
  const live = files.some(isUrl);
  if (live && !files.every(isUrl)) throw new Error("Check files and running pages in separate runs");
  if (live && !out) throw new Error("A running page needs --out, a folder for its report and screenshots");
  if (live && interactive)
    throw new Error("A running page is only looked at: no control is pressed there (leave out --interactive)");
  if (!live) for (const f of files) fs.accessSync(f, fs.constants.R_OK);
  if (storage) fs.accessSync(storage, fs.constants.R_OK);
  if (out) fs.mkdirSync(out, { recursive: true });
  const save = (file, body) => {
    const report = { tool: "mockup-check", version: VERSION, file, interactive, at: new Date().toISOString(), ...body };
    fs.writeFileSync(reportFile(file, out), JSON.stringify(report, null, 2));
    return report;
  };
  let started = false;
  const reports = await withBrowser(
    async (browser) => {
      started = true;
      const done = new Array(files.length);
      let next = 0;
      // a few at a time: each version opens five widths
      await Promise.all(
        Array.from({ length: Math.min(3, files.length, os.availableParallelism()) }, async () => {
          while (next < files.length) {
            const i = next++;
            const r = await checkFile(browser, files[i], { interactive, minutes, out, storage });
            for (const f of r.findings) {
              const why = reasons.find((a) => a.rule === f.rule && (!a.selector || f.selector.includes(a.selector)));
              if (f.level === "error" && why) f.accepted = why.reason;
            }
            done[i] = save(files[i], r);
          }
        }),
      );
      return done;
    },
    [...origins, ...(live ? files : [])],
  ).catch((e) => {
    // no browser here: the versions may still be saved, as not checked. Any other failure is a mistake to fix
    if (!started && !live) for (const f of files) save(f, { files: hashes(f, []), failed: e.message.split("\n")[0] });
    throw e;
  });
  console.log(json ? JSON.stringify(reports) : reports.map(describe).join("\n\n"));
  return reports.some((r) => r.findings.some((f) => f.level === "error" && !f.accepted)) ? 1 : 0;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)))
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`Couldn't check: ${e.message}`);
      process.exit(3);
    },
  );
