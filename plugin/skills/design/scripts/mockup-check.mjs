#!/usr/bin/env node
// Mockup check: measures a mockup before the owner sees it, in PIVOT's own Chromium (docs/pivot-skills-plan.md).
//
//   node mockup-check.mjs <mockup.html …> [--out <folder>] [--interactive] [--accept "<rule>[ <selector>]: <reason>"] [--json]
//
// Each version is opened at desktop, tablet and phone width, on every page of a multi-page version, and read by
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
// Exit code: 0 no open errors, 1 open errors, 3 couldn't run (no Playwright or Chromium, a file that can't be read).
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { destinationPolicy, guardContext, launchOptions, loadPlaywright, startGate } from "./motion-qa.mjs";
import { probe } from "./mockup-probe.mjs";

export const VERSION = 1;
export const WIDTHS = {
  wide: { width: 1800, height: 1000 }, // a large laptop or a monitor: where a layout stops filling the screen
  desktop: { width: 1440, height: 900 },
  tablet: { width: 834, height: 1112 },
  phone: { width: 390, height: 844 },
};
const KINDS = 60; // kinds of control looked at per version
/** How far an interactive version is walked: every distinct control is pressed once, up to these limits. */
const WALK = { clicks: 90, ms: 45_000, alike: 6 };
/** Findings that say the same thing about many controls: one line per version. */
const ONE_LINE = new Set(["touch-target", "does-nothing"]);
const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");
const still =
  "*,*::before,*::after{transition:none!important;animation-duration:0s!important;animation-delay:0s!important;caret-color:transparent!important}";

/**
 * Marks the page's controls and says what each is. `kind` is its tag, classes, role and action; two controls of a kind
 * look alike, so states are read on the first one only. In the page.
 */
function markControls(max) {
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

const finding = (k, rule, level, what, at) => ({
  rule,
  level,
  what: k.name ? `"${k.name}": ${what}` : what,
  selector: k.selector,
  box: k.box,
  at,
});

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
      const rest = await page.evaluate(look, k.id);
      const forced = async (states) => {
        await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: states });
        const now = await page.evaluate(look, k.id);
        await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] });
        return now;
      };
      if ((await forced(["hover"])) === rest)
        findings.push(finding(k, "no-hover", "error", "looks the same under the pointer", at));
      if ((await forced(["focus", "focus-visible"])) === rest)
        findings.push(finding(k, "no-focus", "error", "looks the same with keyboard focus", at));
    }
  } finally {
    await cdp.detach().catch(() => {});
  }
  return findings;
}

/**
 * Walks an interactive version: presses each distinct control once and measures every new screen, menu and dialog that
 * opens, and the controls found there in turn. `open` brings the version back to its first screen.
 */
async function walk(page, open, at) {
  const findings = [];
  const known = new Set();
  const pressed = new Map(); // kind → names already pressed
  const scenes = new Set();
  const until = Date.now() + WALK.ms;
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
  while (queue.length && clicks < WALK.clicks && Date.now() < until) {
    const steps = queue.shift();
    if (!(await replay(steps))) continue;
    const trail = steps.map((s) => s.name || s.kind.split("|")[1]).join('" › "');
    const where = steps.length ? `${at}, after "${trail}"` : at;
    let before = await page.evaluate(scene);
    scenes.add(before);
    if (steps.length) findings.push(...(await page.evaluate(probe, {})).map((f) => ({ ...f, at: where })));
    const controls = await page.evaluate(markControls, 400);
    findings.push(...(await readStates(page, controls, known, where)));
    const tables = await page.evaluate(columns);
    for (const k of controls) {
      if (k.leaves || k.tag === "SELECT") continue;
      if (clicks >= WALK.clicks || Date.now() > until) break;
      const names = pressed.get(k.kind) ?? new Set();
      if (names.has(k.name) || names.size >= WALK.alike) continue;
      pressed.set(k.kind, names.add(k.name));
      clicks++;
      if (!(await press(k).catch(() => false))) {
        if (!(await replay(steps))) break; // covered by something else: the screenshot shows what
        continue;
      }
      const after = await page.evaluate(scene).catch(() => null);
      if (after === before) {
        if (!k.on) findings.push(finding(k, "does-nothing", "warning", "a click changes nothing on the screen", where));
        continue;
      }
      if (after !== null && !scenes.has(after)) {
        scenes.add(after);
        queue.push([...steps, { kind: k.kind, name: k.name }]);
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
      }
      if (!(await replay(steps))) break;
      before = await page.evaluate(scene);
    }
  }
  return { findings, clicks, screens: scenes.size, complete: !queue.length };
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

/** Opens one mockup at every width and page, and returns its grouped findings. */
export async function checkFile(browser, file, { interactive = false, out = null } = {}) {
  const findings = [];
  const shots = [];
  let walked = null;
  const loaded = new Set();
  const name = path.basename(file, path.extname(file));
  for (const [width, viewport] of Object.entries(WIDTHS)) {
    const context = await browser.newContext({ viewport, javaScriptEnabled: interactive, reducedMotion: "reduce" });
    try {
      await guardContext(context);
      const page = await context.newPage();
      page.setDefaultTimeout(15_000);
      page.on("request", (r) => r.url().startsWith("file:") && loaded.add(fileURLToPath(r.url().split(/[?#]/)[0])));
      const open = async (n) => {
        await page.goto(pathToFileURL(file).href, { waitUntil: "load" });
        await page.evaluate(() => document.fonts.ready.then(() => true)).catch(() => {});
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
        // states don't depend on the width: read on the desktop only
        if (width === "desktop") {
          if (interactive) {
            const { findings: more, ...rest } = await walk(page, () => open(n), at);
            findings.push(...more);
            walked = rest;
          } else {
            const controls = await page.evaluate(markControls, 400);
            findings.push(...(await readStates(page, controls, new Set(), at)));
          }
        }
        findings.push(...found.map((f) => ({ ...f, at })));
      }
    } finally {
      await context.close();
    }
  }
  return { files: hashes(file, loaded), findings: group(findings), shots, ...(walked ? { walked } : {}) };
}

/** Starts the browser behind a gate that lets nothing through, and hands it to `run`. */
export async function withBrowser(run) {
  const { chromium } = loadPlaywright();
  const gate = await startGate({
    decide: destinationPolicy({ allowed: [] }),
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

export const reportFile = (file) => `${file}.check.json`;

export function describe(report) {
  const open = report.findings.filter((f) => f.level === "error" && !f.accepted);
  const line = (f) =>
    `  ${f.level === "error" ? (f.accepted ? "accepted" : "ERROR") : "look"}  ${f.rule}: ${f.what} · ${f.selector} at ${f.box.x},${f.box.y}${f.count > 1 ? ` · ${f.count} places` : ""} (${f.at.slice(0, 3).join("; ")}${f.at.length > 3 ? "…" : ""})${f.accepted ? ` · ${f.accepted}` : ""}`;
  return [
    `${path.basename(report.file)}: ${open.length} open error${open.length === 1 ? "" : "s"}, ${report.findings.filter((f) => f.level === "warning").length} to look at`,
    ...report.findings.map(line),
  ].join("\n");
}

async function main(argv) {
  const files = [];
  const accept = [];
  let out = null;
  let interactive = false;
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out") out = path.resolve(argv[++i] ?? "");
    else if (argv[i] === "--accept") accept.push(argv[++i] ?? "");
    else if (argv[i] === "--interactive") interactive = true;
    else if (argv[i] === "--json") json = true;
    else if (argv[i].startsWith("--")) throw new Error(`Unknown option ${argv[i]}`);
    else files.push(path.resolve(argv[i]));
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
  for (const f of files) fs.accessSync(f, fs.constants.R_OK);
  if (out) fs.mkdirSync(out, { recursive: true });
  const save = (file, body) => {
    const report = { tool: "mockup-check", version: VERSION, file, interactive, at: new Date().toISOString(), ...body };
    fs.writeFileSync(reportFile(file), JSON.stringify(report, null, 2));
    return report;
  };
  let started = false;
  const reports = await withBrowser(async (browser) => {
    started = true;
    const done = new Array(files.length);
    let next = 0;
    // a few at a time: each version opens three widths
    await Promise.all(
      Array.from({ length: Math.min(3, files.length, os.availableParallelism()) }, async () => {
        while (next < files.length) {
          const i = next++;
          const r = await checkFile(browser, files[i], { interactive, out });
          for (const f of r.findings) {
            const why = reasons.find((a) => a.rule === f.rule && (!a.selector || f.selector.includes(a.selector)));
            if (f.level === "error" && why) f.accepted = why.reason;
          }
          done[i] = save(files[i], r);
        }
      }),
    );
    return done;
  }).catch((e) => {
    // no browser here: the versions may still be saved, as not checked. Any other failure is a mistake to fix
    if (!started) for (const f of files) save(f, { files: hashes(f, []), failed: e.message.split("\n")[0] });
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
