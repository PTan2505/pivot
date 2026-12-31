#!/usr/bin/env node
// Mockup check: measures a mockup before the owner sees it, in PIVOT's own Chromium (docs/pivot-skills-plan.md).
//
//   node mockup-check.mjs <mockup.html …> [--out <folder>] [--interactive [--page <n or name,…>] [--minutes <1-10>] | --quick] [--accept "<rule>[ <selector>]: <reason>"] [--json]
//   node mockup-check.mjs <http://localhost:3000/page …> --out <folder> [--storage <state.json>] [--allow-origin <origin>]
//
// Each version is opened at six widths, from a wide desktop to a phone, on every page of a multi-page version, and read by
// mockup-probe.mjs: alignment, gaps, fit, borders, radius, contrast. Hover and keyboard focus are then forced on one of
// each kind of control to see whether anything changes; in an interactive version each kind is also clicked, to find
// the ones that do nothing.
//
// --quick is for the fixing in between: an interactive version runs, and every page is measured as it opens, but nothing
// is pressed. It takes seconds instead of minutes, and a round can't be saved on it.
//
// --page is for a change after the whole walk: only the named pages are pressed again, with every page that opens
// differently from when it was walked and every page nobody walked yet. What the earlier walk found on the others is
// kept, and the report names them. The earlier walk is read from the report beside the file, or from --since <mockup>
// when the round moved to a new file. Without --page, --interactive does the same by itself when nothing but the
// stylesheet changed since the walk; after any other change it presses every page, and --page all always does.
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
  landscape: { width: 1024, height: 768 }, // a tablet on its side: a desktop layout with the least room it ever gets
  tablet: { width: 834, height: 1112 },
  phone: { width: 390, height: 844 },
};
const KINDS = 60; // kinds of control looked at per version
/** How far an interactive version is walked, all its pages together: every distinct control once, up to these limits. */
// clicks and ms are per minute asked for (--minutes); `alike` is how many of one kind of control are pressed at most, and
// after `dull` of them opened nothing new the rest wait until everything else has had its turn
const WALK = { clicks: 360, ms: 60_000, alike: 6, dull: 2 };
/** Pages that walk side by side, each in its own context: a third of the machine at most. */
const WALKERS = Math.min(4, Math.max(1, Math.floor(os.cpus().length / 3)));
/** Widths whose pages are also put on one picture, and how many stand side by side. */
const SHEETS = { wide: 2, desktop: 2, phone: 4 };
/** Findings that say the same thing about many controls: one line per version. */
const ONE_LINE = new Set(["touch-target", "does-nothing", "tight-text", "hollow-card"]);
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
    if (el.closest(".pv-bar, [data-mockup-note], [disabled], [aria-disabled=true], [aria-busy=true]")) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.right <= 0 || r.bottom + scrollY <= 0) continue;
    if (r.bottom <= 0 && getComputedStyle(el).position === "fixed") continue; // a skip link that waits above a scrolled page
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const on = el.matches(
      "[aria-current]:not([aria-current=false]), [aria-selected=true], [aria-pressed=true], .on, .active, .selected, .sel, .cur, .current",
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
      inUse: el.contains(document.activeElement),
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
    "strokeWidth",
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

/**
 * Everything drawn on the page now, cheaply: text, sizes and states. A click that changes none of it did nothing.
 * `ticking` names the places that change by themselves (a clock, a countdown), which are left out; with `places` it
 * returns what is drawn at each place instead. A place is an element's tag, id and classes under three ancestors'. In the page.
 */
function scene({ ticking = [], places = false } = {}) {
  const CHOSEN =
    "[aria-current]:not([aria-current=false]), [aria-selected=true], [aria-pressed=true], [aria-checked=true], [data-state=active], [data-state=on], [data-state=checked], .on, .active, .selected, .sel, .cur, .current, .is-active, .is-selected, .is-current";
  const skip = new Set(ticking);
  const own = new Map();
  const step = (e) => {
    if (!own.has(e)) own.set(e, `${e.tagName}${e.id ? `#${e.id}` : ""}.${e.getAttribute("class") ?? ""}`);
    return own.get(e);
  };
  const place = (el) => {
    let path = "";
    for (let e = el, i = 0; e && e !== document.body && i < 4; e = e.parentElement, i++) path = `${step(e)}>${path}`;
    return path;
  };
  const by = {};
  const parts = [scrollY, location.hash, document.activeElement?.tagName === "INPUT"];
  for (const el of document.body.querySelectorAll("*")) {
    if (!el.checkVisibility()) continue;
    const at = places || skip.size ? place(el) : "";
    if (skip.has(at)) continue;
    const r = el.getBoundingClientRect();
    const c = getComputedStyle(el);
    const drawn = [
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
    ];
    if (places) by[at] = `${by[at] ?? ""}${drawn.join(",")};`;
    else parts.push(...drawn);
  }
  // how the chosen ones are marked: a press may change nothing but a line down their side, which nothing above reads
  if (!places)
    for (const el of [...document.querySelectorAll(CHOSEN)].slice(0, 40)) {
      if (!el.checkVisibility() || el.closest(".pv-bar") || (skip.size && skip.has(place(el)))) continue;
      for (const e of [el, el.parentElement, ...[...el.querySelectorAll("*")].slice(0, 8)])
        for (const which of [null, "::before", "::after"]) {
          const c = getComputedStyle(e, which);
          if (which && ["none", "normal"].includes(c.content)) continue;
          parts.push(c.boxShadow, c.borderLeftWidth, c.borderLeftColor, c.borderRightWidth, c.borderRightColor);
          if (which) parts.push(c.backgroundColor, c.left, c.top, c.width, c.height, c.opacity, c.transform);
        }
    }
  return places ? by : parts.join(",");
}

/** The places of a page nobody touches that change all the same: a clock's text, a countdown's bar. */
async function tickingPlaces(page) {
  const was = await page.evaluate(scene, { places: true });
  await page.waitForTimeout(1200);
  const now = await page.evaluate(scene, { places: true });
  return [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((k) => was[k] !== now[k]);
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
        if (n) await page.evaluate((i) => document.querySelectorAll(".pv-bar input[type=radio]")[i].click(), n);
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
      // a control the page put the focus in is already drawn in use: another of its kind can say how it rests
      if (k.inUse) continue;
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

/**
 * How far the menu or list a control just opened stands from it, in px; null when it is beside it, fills a phone's width
 * or isn't there. In the page.
 */
function strayed(id) {
  const el = document.querySelector(`[data-check-id="${id}"]`);
  if (!el || !/^(menu|listbox|true|tree|grid)$/.test(el.getAttribute("aria-haspopup") ?? "")) return null;
  if (el.getAttribute("aria-expanded") === "false") return null;
  const from = el.getBoundingClientRect();
  const away = [...document.querySelectorAll("[role=menu], [role=listbox], [popover]:popover-open")]
    .filter((m) => !m.closest("[inert]") && m.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
    .map((m) => m.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0);
  if (!from.width || !away.length || away.some((r) => r.width > innerWidth * 0.8)) return null;
  const gap = (r) =>
    Math.hypot(
      Math.max(r.left - from.right, from.left - r.right, 0),
      Math.max(r.top - from.bottom, from.top - r.bottom, 0),
    );
  const nearest = Math.min(...away.map(gap));
  return nearest > 48 ? Math.round(nearest) : null;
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
          /(^|\s)(xóa|xoá|hủy|huỷ|làm lại|nhập lại|bỏ hết|effacer|vider|borrar|limpiar|löschen|leeren)|清|消/i.test(
            name,
          )
        )
          return false; // the same in other languages; a name in none of them is told by what it empties (readTyping)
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
  // the other fields somebody filled in: a button that empties them all is there to empty the form
  const others = () =>
    page.evaluate(
      () =>
        [...document.querySelectorAll("textarea, input:not([type]), input[type=text]")].filter(
          (e) => e.checkVisibility() && !e.hasAttribute("data-check-typing") && e.value.trim(),
        ).length,
    );
  const filled = await others();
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
    if (left === "" && filled > 1 && !(await others())) break;
    if (left === "")
      return [finding(f, "typed-lost", "error", `what was typed in it is gone after choosing "${name}" beside it`, at)];
  }
  return [];
}

/** What is on the screen once it stops changing: a page may leave before the next one is there. Half a second at most. */
export async function settled(page, ticking = []) {
  let last = await page.evaluate(scene, { ticking });
  for (let same = 0, i = 0; same < 2 && i < 12; i++) {
    await page.waitForTimeout(40);
    const now = await page.evaluate(scene, { ticking });
    same = now === last ? same + 1 : 0;
    last = now;
  }
  return last;
}

/**
 * Walks an interactive version: presses each distinct control and measures every new screen, menu and dialog that
 * opens, and the controls found there in turn. `visitors` are pages that each show the version by themselves, with an
 * `open` that brings it back to its first screen; they share one list of what is left to press. The kinds pressed least
 * come first, so when the time runs out it has seen some of everything.
 */
async function walk(visitors, at, { clicks: most, ms }, { ticking, homes, elsewhere }) {
  const findings = [];
  const shifts = new Map(); // presses that add or take away something big, one of each kind
  const known = new Set();
  const planned = new Map(); // kind → names already pressed or waiting
  const tried = new Map(); // kind → how many were pressed
  const dull = new Map(); // kind → how many of them opened nothing with a new control in it
  const scenes = new Set(homes); // a press that lands on another page's first screen: that page has its own walk
  const typed = new Set(); // fields already typed in
  const focused = new Set(); // kinds of field already seen in use
  const until = Date.now() + ms;
  let clicks = 0;
  const label = (k) => k.name || k.kind.split("|")[1];
  const trailOf = (steps) => steps.map(label).join('" › "');
  const isNew = (k) => {
    if (k.leaves || k.tag === "SELECT" || elsewhere.has(`${k.kind}|${k.name}`)) return false;
    const names = planned.get(k.kind);
    return !names || (!names.has(k.name) && names.size < WALK.alike);
  };
  const screens = [[]]; // opened, with something not pressed yet
  const presses = []; // { steps, k }
  const isDull = (kind) => (dull.get(kind) ?? 0) >= WALK.dull;
  const next = () => {
    if (screens.length) return { steps: screens.shift() };
    let best = -1;
    const rank = ({ k }) => (tried.get(k.kind) ?? 0) + (isDull(k.kind) ? 1000 : 0);
    for (let i = 0; i < presses.length; i++) if (best < 0 || rank(presses[i]) < rank(presses[best])) best = i;
    return best < 0 ? null : presses.splice(best, 1)[0];
  };

  const visit = async ({ page, open }) => {
    let here = null; // the steps this page has taken, when nothing was pressed since
    let before;
    let tables;
    let big;
    const press = async (step) => {
      const k = (await page.evaluate(markControls, 400)).find((c) => c.kind === step.kind && c.name === step.name);
      if (!k) return false;
      await page.locator(`[data-check-id="${k.id}"]`).click({ timeout: 800 });
      await page.waitForTimeout(80);
      await page.mouse.move(0, 0);
      return true;
    };
    const go = async (steps) => {
      if (here === steps) return true;
      here = null;
      await open();
      for (const step of steps) if (!(await press(step).catch(() => false))) return false;
      before = await settled(page, ticking);
      tables = await page.evaluate(columns);
      big = await page.evaluate(bigThings);
      here = steps;
      return true;
    };
    const lookAt = async (steps) => {
      if (!(await go(steps))) return;
      scenes.add(before);
      const controls = await page.evaluate(markControls, 400);
      for (const k of controls) {
        if (!isNew(k)) continue;
        planned.set(k.kind, (planned.get(k.kind) ?? new Set()).add(k.name));
        presses.push({ steps, k });
      }
      findings.push(
        ...(await readStates(page, controls, known, steps.length ? `${at}, after "${trailOf(steps)}"` : at)),
      );
    };
    const tryOne = async ({ steps, k }) => {
      const trail = trailOf(steps);
      const where = steps.length ? `${at}, after "${trail}"` : at;
      tried.set(k.kind, (tried.get(k.kind) ?? 0) + 1);
      clicks++;
      if (!(await go(steps))) return;
      const mine = before;
      if (!(await press(k).catch(() => false))) {
        here = null; // covered by something else: the screenshot shows what
        return;
      }
      let after = await page.evaluate(scene, { ticking }).catch(() => null);
      if (after !== mine && after !== null) after = await settled(page, ticking).catch(() => null);
      // what closes may leave a moment later, once it has faded
      if (!shifts.has(k.kind) && /close|dismiss|hide|collapse|back|cancel/i.test(k.name))
        await page.waitForTimeout(350);
      if (!shifts.has(k.kind) && shifts.size < 8 && (await page.evaluate(bigThings).catch(() => big)) !== big)
        shifts.set(k.kind, { steps, k });
      if (after === mine) {
        if (!k.on) findings.push(finding(k, "does-nothing", "warning", "a click changes nothing on the screen", where));
        return;
      }
      here = null;
      const far = await page.evaluate(strayed, k.id).catch(() => null);
      if (far)
        findings.push(
          finding(
            k,
            "stray-menu",
            "error",
            `what it opens stands ${far}px away: a menu opens beside its button`,
            where,
          ),
        );
      const seen = after === null || scenes.has(after);
      const fresh = !seen && (await page.evaluate(markControls, 400).catch(() => [])).some(isNew);
      if (!fresh) dull.set(k.kind, (dull.get(k.kind) ?? 0) + 1);
      if (seen) return;
      scenes.add(after);
      if (fresh) screens.push([...steps, { kind: k.kind, name: k.name }]);
      // measured while it is open: the time may run out before this screen's own turn comes
      const opened = `${at}, after "${[trail, label(k)].filter(Boolean).join('" › "')}"`;
      // a list the user opened may hold more words than the page they came to
      const now = (await page.evaluate(probe, {}).catch(() => [])).filter((f) => f.rule !== "wordy-dashboard");
      findings.push(...now.map((f) => ({ ...f, at: opened })));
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
    };
    return { lookAt, tryOne };
  };

  let busy = 0;
  await Promise.all(
    visitors.map(async (visitor) => {
      const { lookAt, tryOne } = await visit(visitor);
      while (Date.now() < until && clicks < most) {
        const task = next();
        if (!task) {
          if (!busy) return;
          await new Promise((done) => setTimeout(done, 40)); // another page may still open something
          continue;
        }
        busy++;
        try {
          await (task.k ? tryOne(task) : lookAt(task.steps));
        } finally {
          busy--;
        }
      }
    }),
  );
  // the time ran out: what nobody has seen the like of, apart from more of what was pressed and opened nothing new
  const left = [];
  let similar = 0;
  for (const { steps, k } of presses)
    if (isDull(k.kind)) similar++;
    else left.push([trailOf(steps), label(k)].filter(Boolean).join('" › "'));
  for (const steps of screens) left.push(trailOf(steps));
  return { findings, clicks, screens: scenes.size, left, similar, shifts: [...shifts.values()] };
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
/** Everything a version is made of except its stylesheets, as one digest: the same twice, only its look can differ. */
function markupOf(file, loaded) {
  const html = fs.readFileSync(file, "utf8").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "<style></style>");
  const rest = Object.entries(hashes(file, loaded)).filter(([name]) => name !== path.basename(file));
  return sha256(html + JSON.stringify(rest.filter(([name]) => !/\.(css|woff2?|ttf|otf)$/i.test(name)).sort()));
}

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
export async function checkFile(
  browser,
  file,
  {
    interactive = false,
    quick = false,
    minutes = 1,
    out = null,
    storage = null,
    only = null,
    before = [],
    excused = () => false,
    lanes = WALKERS,
  } = {},
) {
  const live = isUrl(file);
  let walks = before;
  const most = { clicks: WALK.clicks * minutes, ms: WALK.ms * minutes };
  const loaded = new Set();
  const name = live ? slug(file) : path.basename(file, path.extname(file));
  const atWidth = async (width) => {
    const viewport = WIDTHS[width];
    const findings = [];
    const shots = [];
    const sheets = [];
    const contexts = [];
    let moves = null;
    /** Another page showing the version by itself: what one page stores or presses never reaches the next. */
    const visitor = async () => {
      const context = await browser.newContext({
        viewport,
        javaScriptEnabled: interactive || quick || live,
        reducedMotion: "reduce",
        ...(live ? { bypassCSP: true, ...(storage ? { storageState: storage } : {}) } : {}),
      });
      contexts.push(context);
      await guardContext(context);
      // the gate can't see a method inside TLS: refuse writes here too
      if (live) await context.route("**/*", (r) => (SAFE_METHODS.has(r.request().method()) ? r.continue() : r.abort()));
      const page = await context.newPage();
      page.setDefaultTimeout(15_000);
      page.on("request", (r) => r.url().startsWith("file:") && loaded.add(fileURLToPath(r.url().split(/[?#]/)[0])));
      const open = async (n) => {
        await page.goto(live ? file : pathToFileURL(file).href, { waitUntil: "load" });
        if (live) await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});
        await page.evaluate(() => document.fonts.ready.then(() => true)).catch(() => {});
        if (!moves) {
          // as most people see it: the rest of the check asks for reduced motion
          await page.emulateMedia({ reducedMotion: "no-preference" });
          moves = await page.evaluate(motionOf);
          await page.emulateMedia({ reducedMotion: "reduce" });
        }
        await page.evaluate((css) => {
          document.head.append(Object.assign(document.createElement("style"), { textContent: css }));
        }, still);
        if (interactive || quick) await page.waitForTimeout(150);
        // the page bar's radios (multi-page.html), pressed: a version that draws its pages with a script hears it too
        if (n) await page.evaluate((i) => document.querySelectorAll(".pv-bar input[type=radio]")[i].click(), n);
      };
      return { page, open };
    };
    try {
      const { page, open } = await visitor();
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
        findings.push(...found.map((f) => ({ ...f, at })));
      }
      if (interactive && width === "laptop") {
        const names = await page.evaluate(pageNames);
        const others = await Promise.all(Array.from({ length: WALKERS - 1 }, visitor));
        const visitors = [{ page, open }, ...others];
        const { ticking, homes, controls } = await firstScreens(visitors, pages);
        const looks = homes.map((h) => sha256(h));
        const markup = live ? "" : markupOf(file, loaded);
        const known = (n) =>
          before.find((w) => w?.page === n + 1 && w.name === (names[n] ?? "") && w.look === looks[n] && w.findings);
        // nothing but the stylesheet changed: a page that looks as it did does what it did. One that was left with an
        // error or cut short is pressed again: that is what the change was for
        const sound = (w) => !w.left?.length && !w.findings.some((f) => f.level === "error" && !excused(f));
        const asked = (n) => (only ? named(only, n, names) : known(n)?.markup !== markup || !sound(known(n)));
        const again = Array.from({ length: pages }, (_, n) => n).filter((n) => !known(n) || asked(n));
        walks = [];
        let spent = { clicks: 0, ms: 0 };
        for (let n = 0; n < pages; n++) {
          if (!again.includes(n)) {
            walks.push({ ...known(n), earlier: true });
            continue;
          }
          // each page gets an even share of what is left, so the last page is looked at as well as the first
          const left = again.length - again.indexOf(n);
          const share = { clicks: Math.ceil((most.clicks - spent.clicks) / left), ms: (most.ms - spent.ms) / left };
          const began = Date.now();
          const at = pages > 1 ? `${width}, page ${n + 1}` : width;
          const {
            findings: more,
            shifts,
            ...rest
          } = await walk(
            visitors.map((v) => ({ page: v.page, open: () => v.open(n) })),
            at,
            share,
            { ticking, homes, elsewhere: walkedElsewhere(controls, n) },
          );
          // side by side, whoever ends first reports first: put them back in the page's own order
          more.sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
          more.push(...(await watchShifts(browser, file, shifts, n)));
          spent = { clicks: spent.clicks + rest.clicks, ms: spent.ms + Date.now() - began };
          walks.push({
            page: n + 1,
            name: names[n] ?? "",
            look: looks[n],
            ...(markup ? { markup } : {}),
            at: new Date().toISOString(),
            ...rest,
            ms: Date.now() - began,
            findings: more,
          });
        }
        findings.push(...walks.flatMap((w) => w.findings));
      }
      if (out && pages > 1 && SHEETS[width]) {
        const names = await page.evaluate(pageNames);
        const sheet = path.join(out, `${name}-sheet-${width}.png`);
        await contactSheet(
          browser,
          sheet,
          Array.from({ length: pages }, (_, n) => ({
            file: path.join(out, `${name}-${width}-p${n + 1}.png`),
            label: `${n + 1}. ${names[n] ?? ""}`,
          })),
          { columns: SHEETS[width], tallest: 1.4 * (viewport.height / viewport.width) },
        );
        sheets.push(sheet);
      }
    } finally {
      await Promise.all(contexts.map((c) => c.close()));
    }
    return { findings, shots, sheets };
  };
  // the widths side by side; the walk, which uses several pages itself, on its own at the end
  const results = {};
  const waiting = Object.keys(WIDTHS).filter((w) => !interactive || w !== "laptop");
  await Promise.all(
    Array.from({ length: lanes }, async () => {
      for (let w = waiting.shift(); w; w = waiting.shift()) results[w] = await atWidth(w);
    }),
  );
  if (interactive) results.laptop = await atWidth("laptop");
  const all = (key) => Object.keys(WIDTHS).flatMap((w) => results[w][key]);
  const sheets = all("sheets");
  return {
    ...(live ? {} : { files: hashes(file, loaded) }),
    findings: group(all("findings")),
    shots: all("shots"),
    ...(sheets.length ? { sheets } : {}),
    ...(interactive ? { walked: totals(walks) } : {}),
    ...(walks.length ? { walks } : {}), // a quick check keeps them for the next --page
  };
}

/** What all the pages' walks come to; `earlier` names the pages pressed on an earlier draft only. */
function totals(walks) {
  const sum = (key) => walks.reduce((n, w) => n + (w[key] ?? 0), 0);
  const left = walks.flatMap((w) => w.left ?? []);
  const earlier = walks.filter((w) => w.earlier).map((w) => `${w.page}${w.name ? ` ${w.name}` : ""}`);
  const short = walks.filter((w) => w.left?.length).map((w) => w.page);
  return {
    clicks: sum("clicks"),
    screens: sum("screens"),
    complete: !left.length,
    left,
    similar: sum("similar"),
    ms: sum("ms"),
    ...(short.length && walks.length > 1 ? { unfinished: short } : {}),
    ...(earlier.length ? { earlier } : {}),
  };
}

/** Whether a page was asked for with --page, by its number or its name in the page bar. */
const named = (only, n, names) =>
  only.some(
    (o) => o.toLowerCase() === "all" || o === String(n + 1) || o.toLowerCase() === (names[n] ?? "").toLowerCase(),
  );

/** The names in the page bar, in order. In the page. */
function pageNames() {
  return [...document.querySelectorAll(".pv-bar input[type=radio]")].map((i) =>
    (i.labels?.[0]?.textContent ?? "").replace(/\s+/g, " ").trim(),
  );
}

/** Every page as it opens: what moves by itself, what is drawn, and its controls. */
async function firstScreens(visitors, pages) {
  const each = (run) => {
    let next = 0;
    return Promise.all(
      visitors.map(async (v) => {
        while (next < pages) await run(v, next++);
      }),
    );
  };
  const moving = new Set();
  const homes = new Array(pages);
  const controls = new Array(pages);
  await each(async ({ page, open }, n) => {
    await open(n);
    for (const place of await tickingPlaces(page)) moving.add(place);
  });
  const ticking = [...moving];
  await each(async ({ page, open }, n) => {
    await open(n);
    homes[n] = await settled(page, ticking);
    controls[n] = new Set((await page.evaluate(markControls, 400)).map((k) => `${k.kind}|${k.name}`));
  });
  return { ticking, homes, controls };
}

/**
 * Controls page `n` leaves to another page's walk: what only stands on another page's first screen, and what most pages
 * share (the navigation), which the first page that has it presses. Without this each page walks the whole product.
 */
function walkedElsewhere(controls, n) {
  const skip = new Set();
  const many = Math.max(3, controls.length / 2);
  for (const key of new Set(controls.flatMap((c) => [...c]))) {
    const on = controls.flatMap((c, i) => (c.has(key) ? [i] : []));
    if (!on.includes(n) || (on.length >= many && on[0] !== n)) skip.add(key);
  }
  return skip;
}

/** Several pictures on one, each with its name, so one look covers them all. A long one shows its top. */
export async function contactSheet(browser, file, pictures, { columns = 2, tallest = 1 } = {}) {
  const cell = Math.floor((1800 - 8 * (columns - 1)) / columns);
  const text = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const page = await browser.newPage({ viewport: { width: 1800, height: 400 } });
  try {
    await page.setContent(
      `<body style="margin:0;background:#888;display:grid;grid-template-columns:repeat(${columns},1fr);gap:8px;align-items:start;font:600 15px/24px system-ui">${pictures
        .map(
          (p) =>
            `<figure style="margin:0"><figcaption>${text(p.label)}</figcaption><div style="max-height:${Math.round(cell * tallest)}px;overflow:hidden"><img style="width:100%;display:block" src="data:image/png;base64,${fs.readFileSync(p.file).toString("base64")}"></div></figure>`,
        )
        .join("")}`,
      { waitUntil: "load" },
    );
    await page.screenshot({ path: file, fullPage: true });
  } finally {
    await page.close();
  }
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

/** What the last report beside a mockup says about each page's walk. */
export function earlierWalks(file) {
  try {
    const { walks } = JSON.parse(fs.readFileSync(reportFile(file), "utf8"));
    return Array.isArray(walks) ? walks : [];
  } catch {
    return [];
  }
}

/** An unfinished walk isn't a pass: it says what nobody has looked at. */
const unfinished = ({ clicks, screens, left, unfinished: pages }) =>
  `  NOT FINISHED  time ran out after ${clicks} presses and ${screens} screens; ${left.length} more were never tried: ${left
    .slice(0, 8)
    .map((n) => `"${n}"`)
    .join(
      ", ",
    )}${left.length > 8 ? "…" : ""}. Run it again with ${pages ? `--page ${pages.join(",")} ` : ""}--minutes 3 (10 at most), or try these by hand and say so`;
/** What the time didn't reach but was tried on its like: said once, and no reason to run again. */
const skipped = ({ similar }) =>
  similar ? [`  ${similar} more controls of kinds that had opened nothing new were left when the time ran out`] : [];

export function describe(report) {
  const open = report.findings.filter((f) => f.level === "error" && !f.accepted);
  const line = (f) =>
    `  ${f.level === "error" ? (f.accepted ? "accepted" : "ERROR") : "look"}  ${f.rule}: ${f.what} · ${f.selector} at ${f.box.x},${f.box.y}${f.count > 1 ? ` · ${f.count} places` : ""} (${f.at.slice(0, 3).join("; ")}${f.at.length > 3 ? "…" : ""})${f.accepted ? ` · ${f.accepted}` : ""}`;
  return [
    `${isUrl(report.file) ? report.file : path.basename(report.file)}: ${open.length} open error${open.length === 1 ? "" : "s"}, ${report.findings.filter((f) => f.level === "warning").length} to look at`,
    ...(report.quick ? ["  QUICK  nothing was pressed: run the whole check before saving the round"] : []),
    ...(report.walked && !report.walked.complete ? [unfinished(report.walked)] : []),
    ...(report.walked ? skipped(report.walked) : []),
    ...(report.walked?.earlier
      ? [
          `  EARLIER  not pressed again, they open as they did when they were: page ${report.walked.earlier.join(", page ")}. If your change reaches one of them, name it with --page (--page all presses every page)`,
        ]
      : []),
    ...(report.sheets ? [`  sheets  ${report.sheets.join(" · ")}`] : []),
    ...report.findings.map(line),
  ].join("\n");
}

async function main(argv) {
  const files = [];
  const accept = [];
  let out = null;
  let interactive = false;
  let quick = false;
  let minutes = 1;
  let json = false;
  let storage = null;
  let only = null;
  let since = null;
  const origins = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out") out = path.resolve(argv[++i] ?? "");
    else if (argv[i] === "--accept") accept.push(argv[++i] ?? "");
    else if (argv[i] === "--interactive") interactive = true;
    else if (argv[i] === "--quick") quick = true;
    else if (argv[i] === "--page")
      only = (argv[++i] ?? "")
        .split(",")
        .map((n) => n.trim())
        .filter(Boolean);
    else if (argv[i] === "--since") since = path.resolve(argv[++i] ?? "");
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
      'Usage: mockup-check.mjs <mockup.html …> [--out <folder>] [--interactive [--page <n,…>] | --quick] [--accept "<rule>: <reason>"]',
    );
  const reasons = accept.map((a) => {
    const m = /^([a-z-]+)(?:\s+([^:]+))?:\s*(\S.{4,})$/.exec(a);
    if (!m) throw new Error(`--accept needs "<rule>: <reason>" or "<rule> <selector>: <reason>", got "${a}"`);
    return { rule: m[1], selector: m[2]?.trim(), reason: m[3] };
  });
  const live = files.some(isUrl);
  if (live && !files.every(isUrl)) throw new Error("Check files and running pages in separate runs");
  if (live && !out) throw new Error("A running page needs --out, a folder for its report and screenshots");
  if (quick && interactive) throw new Error("--quick presses nothing: leave out --interactive, or run the whole check");
  if (only && (!interactive || files.length !== 1 || !only.length))
    throw new Error("--page takes the pages to press again, with --interactive and one mockup");
  if (since && files.length !== 1) throw new Error("--since is for one mockup");
  if (live && interactive)
    throw new Error("A running page is only looked at: no control is pressed there (leave out --interactive)");
  if (!live) for (const f of files) fs.accessSync(f, fs.constants.R_OK);
  if (storage) fs.accessSync(storage, fs.constants.R_OK);
  if (out) fs.mkdirSync(out, { recursive: true });
  const save = (file, body) => {
    const report = {
      tool: "mockup-check",
      version: VERSION,
      file,
      interactive,
      ...(quick ? { quick } : {}),
      at: new Date().toISOString(),
      ...body,
    };
    fs.writeFileSync(reportFile(file, out), JSON.stringify(report, null, 2));
    return report;
  };
  let started = false;
  const reports = await withBrowser(
    async (browser) => {
      started = true;
      const done = new Array(files.length);
      const atOnce = Math.min(3, files.length, os.availableParallelism());
      let next = 0;
      // a few at a time: each version opens six widths, side by side when it is the only one
      await Promise.all(
        Array.from({ length: atOnce }, async () => {
          while (next < files.length) {
            const i = next++;
            const r = await checkFile(browser, files[i], {
              interactive,
              quick,
              minutes,
              out,
              storage,
              only,
              lanes: Math.max(1, Math.floor(WALKERS / atOnce)),
              before: live ? [] : earlierWalks(since ?? files[i]),
              excused: (f) =>
                reasons.some((a) => a.rule === f.rule && (!a.selector || f.selector.includes(a.selector))),
            });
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
