// The check a mockup passes before the owner sees it (plugin/skills/design/scripts/mockup-check.mjs), in PIVOT's own
// Chromium, like motion-qa.test.mjs: each slip is drawn on purpose, next to a page that has none.
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const script = path.resolve(import.meta.dirname, "../../../plugin/skills/design/scripts/mockup-check.mjs");
const run = promisify(execFile);
let dir;
let check;
beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "mockup-check-"));
  check = await import(script);
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

const BASE = `*{box-sizing:border-box}body{margin:0;font:14px/20px sans-serif;color:#111;background:#fff}
button,select,input{font:inherit;height:36px;border:1px solid #888;border-radius:8px;background:#fff;color:#111;padding:0 12px}
button:hover,a:hover,select:hover{background:#eee}button:focus-visible,a:focus-visible,select:focus-visible{outline:2px solid #06c}`;
const PILL =
  ".pill{display:inline-block;padding:8px 12px;border-radius:18px;transition:background 120ms}.pill:hover{background:#eee}.pill a:hover{background:none}";
const page = (body, css = "") =>
  `<!doctype html><html><head><style>${BASE}${PILL}${css}</style></head><body>${body}</body></html>`;
const write = (name, html) => {
  const file = path.join(dir, name);
  fs.writeFileSync(file, html);
  return file;
};
const rules = (r, level) =>
  [...new Set(r.findings.filter((f) => !level || f.level === level).map((f) => f.rule))].sort();

const CLEAN = page(
  `<main style="padding:24px"><h1>Members</h1><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><input aria-label="Search" placeholder="Search"><button>Invite</button></div>
   <ul style="list-style:none;padding:0;display:grid;gap:16px"><li>Ann Lee</li><li>Bo Chan</li><li>Cy Diaz</li></ul>
   <span class="pill"><a href="#m" style="background:none">Members</a></span>
   <ol style="list-style:none;padding:0">${["1", "10", "2"].map((n) => `<li class="line" style="display:flex;padding:8px 0"><span style="width:20px;text-align:center">${n}</span>Tablets</li>`).join("")}</ol></main>`,
);

describe("mockup-check", () => {
  it("walks past a clock that ticks, a chart's bars and a field already in use", { timeout: 60_000 }, async () => {
    const bars = [40, 44, 47, 52, 49]
      .map(
        (h, i) =>
          `<button class="bar${i === 3 ? " peak" : ""}" style="height:${h}px" aria-label="Day ${i + 1}: ${h}"></button>`,
      )
      .join("");
    const file = write(
      "ticking.html",
      page(
        `<main style="padding:24px"><h1>Today</h1><p id="clock">10:00:00</p>
         <div style="display:flex;gap:8px;align-items:flex-end;height:80px">${bars}</div>
         <p><button id="dead">Print</button></p><p><button id="more">Show the notes</button></p>
         <dialog id="d" aria-label="Notes" style="border:1px solid #888;padding:16px"><button class="plain" autofocus>Close</button></dialog></main>
         <script>let n=0;setInterval(()=>{n++;clock.textContent="10:00:"+String(n).padStart(2,"0")},100);
         more.onclick=()=>d.showModal();d.querySelector("button").onclick=()=>d.close();
         document.querySelectorAll(".bar").forEach(b=>b.onclick=()=>{document.querySelector("h1").textContent=b.ariaLabel})</script>`,
        `.bar{width:24px;padding:0;border-radius:4px 4px 0 0;transition:background 120ms}.plain:focus{outline:2px solid #06c}`,
      ),
    );
    const r = await check.withBrowser((browser) => check.checkFile(browser, file, { interactive: true }));
    // the clock is not an answer to a press: a button that does nothing is still found, and the walk comes to an end
    expect(r.findings.find((f) => f.rule === "does-nothing")?.what).toContain("Print");
    expect(r.walked.complete).toBe(true);
    expect(r.walked.screens).toBeLessThan(12);
    expect(rules(r, "error")).not.toContain("mixed-height");
    expect(rules(r, "error")).not.toContain("off-line");
    expect(rules(r, "error")).not.toContain("no-focus");
  });

  it("an app screen painted in colours is an error, a neutral one is not", { timeout: 60_000 }, async () => {
    const app = (side, card, badge) =>
      page(
        `<nav style="position:fixed;left:0;top:0;bottom:0;width:232px;background:${side}">${["Overview", "Orders", "Stock"].map((x, i) => `<a href="#${i}" class="pill" style="display:block;color:#111;background:#fff" ${i ? "" : 'aria-current="page"'}>${x}</a>`).join("")}</nav>
         <main style="margin-left:232px;padding:24px"><h1>Overview</h1><section style="height:300px;padding:24px;background:${card}">12 orders <span style="background:${badge};padding:2px 8px">3 late</span></section></main>`,
        "@media (max-width:900px){nav{display:none}main{margin:0!important}}",
      );
    const cases = {
      calm: ["#f1f1ef", "#ffffff", "#fbe2df"],
      dark: ["#141413", "#ffffff", "#fbe2df"],
      side: ["#0f5c43", "#ffffff", "#fbe2df"],
      card: ["#f1f1ef", "#ffd43b", "#fbe2df"],
    };
    const files = Object.entries(cases).map(([k, c]) => write(`colour-${k}.html`, app(...c)));
    const out = await check.withBrowser((browser) => Promise.all(files.map((f) => check.checkFile(browser, f))));
    const said = out.map((r) => r.findings.find((f) => f.rule === "colourful")?.level ?? null);
    expect(said).toEqual([null, null, "error", "error"]);
  });

  it("a dashboard says little, and a page people work in may say more", { timeout: 60_000 }, async () => {
    const say = (n) => Array.from({ length: n }, (_, i) => `<p>word${i} more</p>`).join("");
    const app = (places, at, title, n) =>
      page(
        `<nav style="position:fixed;left:0;top:0;width:200px">${places.map((x, i) => `<a href="#${i}" class="pill" style="display:block;color:#111" ${i === at ? 'aria-current="page"' : ""}>${x}</a>`).join("")}</nav>
         <main style="margin-left:220px;padding:24px;columns:6"><h1>${title}</h1>${say(n)}</main>`,
        "p{margin:0}@media (max-width:900px){nav{display:none}main{margin:0!important;columns:1!important}}",
      );
    const cases = {
      full: [["Overview", "Orders", "Stock"], 0, "Overview", 110],
      some: [["Tổng quan", "Đơn hàng", "Kho"], 0, "Tổng quan", 74],
      much: [["Tổng quan", "Đơn hàng", "Kho"], 0, "Tổng quan", 90],
      calm: [["Overview", "Orders", "Stock"], 0, "Overview", 60],
      opens: [["Board", "Orders", "Stock"], 0, "Board", 100],
      behind: [["Overview", "Board", "Stock"], 1, "Board", 100],
      homes: [["Lists", "Home visits", "Stock"], 1, "Home visits", 100],
    };
    const files = Object.entries(cases).map(([k, c]) => write(`dash-${k}.html`, app(...c)));
    const out = await check.withBrowser((browser) => Promise.all(files.map((f) => check.checkFile(browser, f))));
    const said = out.map((r) => r.findings.find((f) => f.rule === "wordy-dashboard")?.level ?? null);
    expect(said).toEqual(["error", "warning", "error", null, "warning", null, null]);
  });

  it("a console's charts are the three everybody knows, large enough to read", { timeout: 60_000 }, async () => {
    const { charts, chartCss } = await import(path.resolve(path.dirname(script), "chart.mjs"));
    const app = (inside) =>
      page(
        `<nav style="position:fixed;left:0;top:0;width:200px">${["Overview", "Orders", "Stock"].map((x, i) => `<a href="#${i}" class="pill" style="display:block;color:#111" ${i ? "" : 'aria-current="page"'}>${x}</a>`).join("")}</nav>
         <main style="margin-left:220px;padding:24px"><h1>Overview</h1>${inside}</main>`,
        `${chartCss()}@media (max-width:900px){nav{display:none}main{margin:0!important}}`,
      );
    const piece = '<i style="width:20px;height:20px;background:#111;border-radius:4px"></i>';
    const series = [{ name: "Orders", values: [4, 4, 4, 4, 4, 4, 4] }];
    const labels = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
    const cases = {
      pieces: `<div style="display:flex;gap:4px">${piece.repeat(9)}</div>`,
      dots: `<ul>${labels.map((l) => `<li style="display:flex;gap:8px"><i style="width:8px;height:8px;background:#0a0"></i>${l}</li>`).join("")}</ul>`,
      tiny: `<svg width="120" height="40" viewBox="0 0 120 40"><path fill="none" stroke="#111" d="${labels.map((_, i) => `${i ? "L" : "M"}${i * 20} ${(i % 3) * 10 + 5}.25`).join(" ")} L 119.5 12.25 L 119.75 13.5"/></svg>`,
      good: charts.columns({ title: "Orders", labels, series }) + charts.line({ title: "Orders", labels, series }),
    };
    const files = Object.entries(cases).map(([k, c]) => write(`chart-${k}.html`, app(c)));
    const out = await check.withBrowser((browser) => Promise.all(files.map((f) => check.checkFile(browser, f))));
    const said = out.map((r) => {
      const f = r.findings.find((x) => /-chart$/.test(x.rule));
      return f ? `${f.level} ${f.rule}` : null;
    });
    expect(said).toEqual(["error odd-chart", null, "warning tiny-chart", null]);
    // a chart from the script passes every other rule as well
    expect(rules(out[3], "error")).toEqual([]);
  });

  it("finds a hole in a table, a date nobody can pick and a sidebar that can't fold", { timeout: 60_000 }, async () => {
    const names = ["Ann Lee", "Bo Chan", "Cy Diaz", "Di Evans"];
    const table = (cols) =>
      `<table style="width:100%;table-layout:fixed;border-collapse:collapse"><colgroup>${cols.map((w) => `<col style="width:${w}">`).join("")}</colgroup>
       <thead><tr><th>Time</th><th>Van</th><th>Customer</th><th>Phone</th><th>State</th></tr></thead>
       <tbody>${names.map((n) => `<tr><td>11:00</td><td>YE24 DHS</td><td>${n}</td><td>07700 900</td><td>Booked</td></tr>`).join("")}</tbody></table>`;
    const day = (date) =>
      `<div style="display:flex;gap:8px;align-items:center"><button aria-label="Previous day">&lt;</button>${date}<button aria-label="Next day">&gt;</button></div>`;
    const shell = (fold) =>
      `<aside id="side" style="position:fixed;left:0;top:0;width:220px;height:100vh;background:#f2f2f2;padding:16px">${fold}<nav><a href="#a" class="pill" style="color:#111">Bookings</a></nav></aside>`;
    const css =
      "th,td{text-align:left;padding:8px 12px}main{margin-left:220px;padding:24px}@media (max-width:900px){#side{display:none}main{margin:0}}";
    const bad = write(
      "console-bad.html",
      page(
        `${shell("")}<main><h1>Bookings</h1>${day("<strong>Friday 8 January</strong>")}${table(["90px", "110px", "auto", "110px", "90px"])}</main>`,
        css,
      ),
    );
    const good = write(
      "console-good.html",
      page(
        `${shell('<button aria-label="Collapse sidebar">&lt;</button>')}<main><h1>Bookings</h1>${day('<button aria-haspopup="dialog">Friday 8 January</button>')}${table(["18%", "20%", "24%", "20%", "18%"])}</main>`,
        css,
      ),
    );
    const native = write(
      "console-native.html",
      page(`<main><h1>Bookings</h1><input type="date" aria-label="Day"></main>`),
    );
    const NEW = ["no-date-picker", "sidebar-fixed", "system-list", "uneven-columns"];
    const [b, g, n] = await check.withBrowser((browser) =>
      Promise.all([bad, good, native].map((f) => check.checkFile(browser, f))),
    );
    const found = (r) => rules(r).filter((x) => NEW.includes(x));
    expect(found(b)).toEqual(["no-date-picker", "sidebar-fixed", "uneven-columns"]);
    expect(b.findings.find((f) => f.rule === "uneven-columns").what).toMatch(/^"Customer": \d+px of nothing after/);
    expect(found(g)).toEqual([]);
    expect(found(n)).toEqual(["system-list"]);
  });

  it(
    "reads hover at its end when the page's own reduced-motion rule keeps colours easing",
    { timeout: 60_000 },
    async () => {
      const eased = write(
        "eased-hover.html",
        page(
          `<main class="app"><h1>Team</h1><button class="b">Invite</button></main>`,
          `.b{height:44px;padding:0 16px;background:#fff;transition:background-color .2s}.b:hover{background:#dde}
         @media (prefers-reduced-motion:reduce){.app *{transition-property:background-color!important;transition-duration:120ms!important}}`,
        ),
      );
      const r = await check.withBrowser((browser) => check.checkFile(browser, eased));
      expect(rules(r)).not.toContain("no-hover");
    },
  );

  it("finds each slip in a static version, and nothing wrong on a clean one", { timeout: 60_000 }, async () => {
    const slips = {
      "sideways-scroll": `<div style="width:2000px;height:20px;background:#ddd"></div>`,
      "mixed-radius": `<div style="display:flex;gap:8px;align-items:center"><input aria-label="a"><input aria-label="b" style="border-radius:18px"></div>`,
      "mixed-height": `<div style="display:flex;gap:8px;align-items:center"><button>One</button><button style="height:32px">Two</button></div>`,
      "uneven-gaps": `<div style="display:flex"><p class="c">One</p><p class="c" style="margin-left:8px">Two</p><p class="c" style="margin-left:14px">Three</p></div>`,
      "off-edge": `${[0, 0, 3].map((x) => `<p class="same" style="margin:0 0 8px ${x}px">Member</p>`).join("")}`,
      "page-off-centre": `<div style="max-width:700px"><h1>Members</h1><p>Everyone in the workspace.</p></div>`,
      "side-stripe": `<div style="border-left:4px solid #06c;padding:12px;width:300px">A note that shouts</div>`,
      "rounded-join": `<div style="display:flex"><i style="width:80px;height:10px;background:#25a;border-radius:3px"></i><i style="width:40px;height:10px;background:#a22"></i></div>`,
      "system-list": `<select aria-label="Status" style="appearance:none"><option>All</option></select>`,
      "double-focus": `<input aria-label="Name" class="gap"><style>.gap:focus-visible{outline:2px solid #06c;outline-offset:2px}</style>`,
      stretched: `<button style="width:900px">Save</button>`,
      "cut-short": `<p style="width:30px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">Greve Bridges</p>`,
      "touches-edge": `<div style="background:#ddd;width:200px">Text at the very edge</div>`,
      "select-arrow": `<select aria-label="Status"><option>All projects</option></select>`,
      "double-line": `<div style="border:1px solid #888;width:300px"><div style="border-top:1px solid #888;height:60px"></div></div>`,
      contrast: `<p style="color:#aaa">Too pale to read</p>`,
      "text-overlap": `<p style="margin:0">First line here</p><p style="margin:-14px 0 0">Second line here</p>`,
      "clipped-text": `<p style="width:80px;overflow:hidden;white-space:nowrap">A label that is much too long</p>`,
      "no-hover": `<button style="background:#fff!important">Flat</button>`,
      "no-focus": `<a href="#x" style="outline:none!important">Link</a>`,
      "touch-target": `<button style="height:20px">Tiny</button>`,
    };
    await check.withBrowser(async (browser) => {
      const clean = await check.checkFile(browser, write("clean.html", CLEAN));
      expect(rules(clean, "error")).toEqual([]);
      const names = Object.keys(slips);
      const found = await Promise.all(
        names.map((n) =>
          check.checkFile(browser, write(`${n}.html`, page(`<main style="padding:24px">${slips[n]}</main>`))),
        ),
      );
      for (const [i, n] of names.entries()) expect(rules(found[i], "error"), n).toContain(n);
    });
  });

  it(
    "refuses a line down one side in any colour, and leaves dividers, quotes and timelines",
    { timeout: 60_000 },
    async () => {
      const dark =
        "main{padding:24px;background:#1c1c1c;color:#eee;min-height:300px}main button{background:none;color:#eee;border:0}";
      const menu = (css, on = 'aria-pressed="true"', extra = "") =>
        page(
          `<main><div class="menu" style="position:relative;width:200px;display:grid;gap:4px"><button class="i">All</button><button class="i" ${on}>Pricing pages${extra}</button><button class="i">Docs</button></div></main>`,
          `${dark}.i{position:relative;text-align:left;border-radius:8px}${css}`,
        );
      const body = (html, css = "") => page(`<main style="padding:24px">${html}</main>`, css);
      const marks = {
        "white shadow": menu(".i[aria-pressed=true]{background:#2a2a2a;box-shadow:inset 2px 0 0 #fff}"),
        "grey border": menu(
          ".i[aria-current]{background:#2a2a2a;border-left:2px solid #999!important}",
          'aria-current="page"',
        ),
        "silver bar": menu(
          '.i[aria-selected=true]::before{content:"";position:absolute;left:0;top:8px;width:3px;height:20px;background:silver}',
          'aria-selected="true"',
        ),
        "thin line": menu(".sel{box-shadow:inset 1px 0 0 #fff}", 'class="i sel"').replace(
          'class="i" class="i sel"',
          'class="i sel"',
        ),
        "a piece of its own": menu(
          ".i i{position:absolute;left:0;top:8px;width:2px;height:20px;background:#fff}",
          'aria-checked="true"',
          "<i></i>",
        ),
        "a mark that slides": menu(
          '.menu::before{content:"";position:absolute;left:0;top:0;width:2px;height:36px;background:#fff;transform:translateY(40px)}',
        ),
        "chosen row": body(
          `<table style="border-spacing:0;width:400px">${["Ann", "Bo", "Cy"].map((n, i) => `<tr${i === 1 ? ' aria-selected="true"' : ""}><td>${n}</td><td>Editor</td></tr>`).join("")}</table>`,
          "td{padding:8px 12px;border-bottom:1px solid #ddd}tr[aria-selected] td:first-child{box-shadow:inset 3px 0 0 #111}",
        ),
        "grey card": body(
          `<div style="width:300px;padding:16px;border-radius:8px;background:#f4f4f4;border-left:4px solid #888">Backups run at night</div>`,
        ),
        "black alert": body(
          `<div role="alert" style="width:300px;padding:16px;border-left:3px solid #111">Payment failed</div>`,
        ),
      };
      const structure = {
        "pane divider": body(
          `<div style="display:flex;width:800px"><aside style="width:200px;padding:12px;border-right:2px solid #999"><button aria-pressed="true" style="background:#eee">All</button></aside><section style="flex:1;padding:12px">Results</section></div>`,
        ),
        "divider on the second pane": body(
          `<div style="display:flex;width:800px"><div style="width:300px;padding:12px">List</div><div style="flex:1;padding:12px;border-radius:4px;background:#f6f6f6;border-left:2px solid #888">Detail</div></div>`,
        ),
        "joined buttons": body(
          `<div style="display:flex;width:200px;border:1px solid #888"><button class="j">List</button><button class="j" aria-pressed="true">Map</button></div>`,
          ".j{border:0;border-radius:0;flex:1}.j+.j{border-left:1px solid #888}.j[aria-pressed=true]{background:#ddd}",
        ),
        cells: body(
          `<table style="border-collapse:collapse;width:400px">${["Ann", "Bo", "Cy"].map((n, i) => `<tr${i === 1 ? ' aria-selected="true" style="background:#eee"' : ""}><td>${n}</td><td>Editor</td></tr>`).join("")}</table>`,
          "td{padding:8px 12px;border-left:2px solid #888}",
        ),
        quote: body(
          `<blockquote style="margin:0;width:300px;padding:4px 16px;border-left:3px solid #888">It saved us a week.</blockquote>`,
        ),
        timeline: body(
          `<ol style="list-style:none;margin:0;padding:0;width:300px">${["Ordered", "Packed", "Sent"].map((n, i) => `<li${i === 1 ? ' aria-current="step" style="font-weight:700"' : ""}>${n}</li>`).join("")}</ol>`,
          "li{padding:10px 16px;border-left:2px solid #888}",
        ),
        crumbs: body(
          `<ol style="list-style:none;margin:0;padding:0;display:flex;gap:12px"><li><a href="#a">Library</a></li><li style="padding-left:12px;border-left:1px solid #888"><span aria-current="page">Pricing pages</span></li></ol>`,
        ),
        "column being resized": body(
          `<div style="display:flex;width:400px"><div aria-selected="true" style="position:relative;width:200px;padding:8px 12px;background:#eee">Name<i class="resizer" style="position:absolute;right:0;top:0;width:3px;height:36px;background:#555;cursor:col-resize"></i></div></div>`,
        ),
        caret: body(
          `<div role="option" aria-selected="true" style="position:relative;width:200px;height:36px;padding:8px 4px;background:#eee"><i class="caret" style="position:absolute;left:4px;top:8px;width:2px;height:20px;background:#111"></i></div>`,
        ),
        "a chosen item with a ground": menu(".i[aria-pressed=true]{background:#333;font-weight:600}"),
      };
      await check.withBrowser(async (browser) => {
        const read = (cases) =>
          Promise.all(
            Object.entries(cases).map(async ([name, html]) => {
              const r = await check.checkFile(browser, write(`side-${name.replace(/ /g, "-")}.html`, html));
              return [name, rules(r, "error").includes("side-stripe")];
            }),
          );
        const all = (cases, found) => Object.keys(cases).map((name) => [name, found]);
        expect(await read(marks)).toEqual(all(marks, true));
        expect(await read(structure)).toEqual(all(structure, false));
      });
    },
  );

  it("sees the line a press brings, even when nothing else changes", { timeout: 60_000 }, async () => {
    const list = (css) =>
      page(
        `<main style="padding:24px;background:#1c1c1c;min-height:300px"><div style="width:200px;display:grid;gap:4px">${["All", "Pricing pages", "Docs"].map((n) => `<button class="i" aria-pressed="false">${n}</button>`).join("")}</div></main>
         <script>document.querySelectorAll(".i").forEach((b) => (b.onclick = () => document.querySelectorAll(".i").forEach((o) => o.setAttribute("aria-pressed", o === b))));</script>`,
        `.i{position:relative;background:none;color:#eee;border:0;text-align:left}${css}`,
      );
    const cases = {
      shadow: ".i[aria-pressed=true]{box-shadow:inset 2px 0 0 #fff}",
      bar: '.i[aria-pressed=true]::before{content:"";position:absolute;left:0;top:8px;width:2px;height:20px;background:#fff}',
      ground: ".i[aria-pressed=true]{background:#333}",
    };
    await check.withBrowser(async (browser) => {
      const [shadow, bar, ground] = await Promise.all(
        Object.entries(cases).map(([n, css]) =>
          check.checkFile(browser, write(`pressed-${n}.html`, list(css)), { interactive: true }),
        ),
      );
      for (const r of [shadow, bar]) {
        const line = r.findings.find((f) => f.rule === "side-stripe");
        expect(line).toMatchObject({
          level: "error",
          at: expect.arrayContaining([expect.stringContaining('after "')]),
        });
        expect(line.at.every((at) => at.includes("after"))).toBe(true); // at rest nothing is chosen
        expect(rules(r)).not.toContain("does-nothing");
      }
      expect(rules(ground)).not.toContain("side-stripe");
    });
  });

  it(
    "finds the second focus line inside a boxed field, and accepts a box that shows the focus alone",
    { timeout: 60_000 },
    async () => {
      const css = (ring) =>
        `.f{display:flex;height:44px;width:300px;border:1px solid #777;border-radius:8px}.f:focus-within{border-color:#111}
       .f input{flex:1;border:0!important;background:none}.f input:focus-visible{outline:${ring}}`;
      const body = `<main style="padding:24px"><label class="f"><input aria-label="Search" placeholder="Search"></label></main>`;
      await check.withBrowser(async (browser) => {
        const [two, one] = await Promise.all(
          ["2px solid #06c", "0"].map((ring, i) =>
            check.checkFile(browser, write(`boxed-${i}.html`, page(body, css(ring)))),
          ),
        );
        expect(rules(two, "error")).toContain("double-focus");
        expect(rules(one)).not.toContain("double-focus");
        // a field on a screen that opens later is read too
        const later = `<main style="padding:24px"><input aria-label="Plain" style="border:0;outline:0"><button onclick="document.getElementById('d').hidden=false">Edit team</button><section id="d" hidden>${body}</section></main>`;
        const opened = await check.checkFile(browser, write("boxed-later.html", page(later, css("2px solid #06c"))), {
          interactive: true,
        });
        expect(rules(opened, "error")).toContain("double-focus");
      });
    },
  );

  it("measures a page that fades in, not the empty moment before it", { timeout: 60_000 }, async () => {
    // both pages leave the same blank screen for 130 ms: read too early, the second one looks already seen
    const html = page(
      `<nav><button data-to="a">Orders</button> <button data-to="b">Stock</button></nav>
       <main style="padding:24px"><section id="home"><h1>Home</h1></section>
       <section id="a" hidden><h1>Orders</h1></section><section id="b" hidden><h1>Stock</h1><p style="color:#aaa">Too pale to read</p></section></main>
       <script>document.querySelectorAll("[data-to]").forEach((b) => (b.onclick = () => {
         document.querySelectorAll("section").forEach((s) => (s.hidden = true));
         setTimeout(() => (document.getElementById(b.dataset.to).hidden = false), 130);
       }));</script>`,
    );
    const r = await check.withBrowser((browser) =>
      check.checkFile(browser, write("fades-in.html", html), { interactive: true }),
    );
    expect(rules(r, "error")).toContain("contrast");
  });

  it("takes a drawn drop-down and an open calendar for what they are", { timeout: 60_000 }, async () => {
    const days = Array.from({ length: 30 }, (_, i) => `<button style="width:44px">${i + 1}</button>`).join("");
    const body = `<main style="padding:24px"><button role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-label="Mechanic">Anyone</button>
      <div><button aria-label="Previous month">&lt;</button> <b>April</b> <button aria-label="Next month">&gt;</button>
      <div style="width:320px;display:grid;grid-template-columns:repeat(7,44px)">${days}</div></div></main>`;
    const r = await check.withBrowser((browser) => check.checkFile(browser, write("parts.html", page(body))));
    expect(rules(r)).not.toContain("name-differs");
    expect(rules(r)).not.toContain("no-date-picker");
  });

  it("reads text on a marker that slides behind it", { timeout: 60_000 }, async () => {
    const nav = (left) => `<style>.p{position:relative;isolation:isolate;display:flex;width:300px;background:#40281c}
      .p::before{content:"";position:absolute;z-index:-1;left:${left}px;top:0;width:150px;height:44px;background:#fff}
      .p button{width:150px;height:44px;border:0;background:none;color:#2b1d14}.p button+button{color:#f3e4d0}</style>
      <main style="padding:24px"><div class="p"><button>Overview</button><button>Repairs</button></div></main>`;
    await check.withBrowser(async (browser) => {
      const under = await check.checkFile(browser, write("piece.html", page(nav(0))));
      expect(rules(under)).not.toContain("contrast");
      expect(rules(under)).not.toContain("invisible-text");
      // the marker stands under the other one: now both really can't be read
      const beside = await check.checkFile(browser, write("piece-off.html", page(nav(150))));
      expect(rules(beside).filter((r) => ["contrast", "invisible-text"].includes(r)).length).toBeGreaterThan(0);
    });
  });

  it(
    "sees a sliding mark that stopped beside the chosen tab, on a page a script draws",
    { timeout: 60_000 },
    async () => {
      const css = (left) => `.seg{position:relative;isolation:isolate;display:flex;width:300px;background:#ddd}
      .seg::before{content:"";position:absolute;z-index:-1;left:0;top:0;width:150px;height:44px;background:#fff;transform:translateX(${left}px)}
      .seg button{width:150px;height:44px;border:0;background:none}`;
      const tabs = `<h1>Stock</h1><div class="seg"><button aria-pressed="true">To order</button><button aria-pressed="false">All</button></div>`;
      // the second page is drawn only when its radio says it changed, as a prototype's own script does
      const drawn = (left) =>
        page(
          `<nav class="pv-bar" style="height:36px"><input type="radio" name="p" id="a" checked><label for="a">One</label><input type="radio" name="p" id="b"><label for="b">Two</label></nav>
         <main style="padding:24px"><h1>Stock</h1><p>Nothing here yet.</p></main>
         <script>document.getElementById("b").addEventListener("change",()=>{document.querySelector("main").innerHTML=${JSON.stringify(tabs)}})</script>`,
          css(left),
        );
      await check.withBrowser(async (browser) => {
        const quick = (name, left) => check.checkFile(browser, write(name, drawn(left)), { quick: true });
        const [off, right] = await Promise.all([quick("mark-off.html", 150), quick("mark-on.html", 0)]);
        expect(off.findings.find((f) => f.rule === "marker-off")?.what).toContain("To order");
        expect(off.walked).toBeUndefined();
        expect(rules(right)).not.toContain("marker-off");
      });
    },
  );

  it(
    "sees a side menu whose foot the page bar pushed away, and words on the edge of a block",
    { timeout: 60_000 },
    async () => {
      const menu = (h, pad) =>
        page(`<nav class="pv-bar" style="height:36px"></nav><div style="display:flex;align-items:flex-start">
      <aside style="position:sticky;top:0;width:200px;height:${h};background:#eee;display:flex;flex-direction:column;justify-content:space-between;padding:16px"><button>Orders</button><button>Account</button></aside>
      <main style="flex:1;padding:24px"><h1>Orders</h1><div style="background:#cde;width:160px;height:60px;padding:8px ${pad}px">Ann Lee</div></main></div>`);
      await check.withBrowser(async (browser) => {
        const [bad, good] = await Promise.all([
          check.checkFile(browser, write("foot.html", menu("100vh", 4))),
          check.checkFile(browser, write("foot-ok.html", menu("calc(100vh - 36px)", 12))),
        ]);
        expect(rules(bad, "error")).toContain("foot-cut");
        expect(rules(bad, "warning")).toContain("tight-text");
        expect(rules(good)).not.toContain("foot-cut");
        expect(rules(good)).not.toContain("tight-text");
      });
    },
  );

  it(
    "mentions a chart with room under it but never refuses for it, and lets a list or a form end early",
    { timeout: 60_000 },
    async () => {
      const card = (body, h) =>
        `<section style="background:#eef;border-radius:12px;padding:16px;height:${h}">${body}</section>`;
      const chart = `<h2>Orders</h2><svg width="400" height="140" role="img" aria-label="Orders by day"><path d="M0 120L200 40L400 90" stroke="#06c" fill="none"/></svg>`;
      const board = (h) =>
        page(`<main style="padding:24px;height:${h};display:grid;grid-template-rows:auto 1fr;gap:16px"><h1 style="margin:0">Sales</h1>
      <div style="display:grid;grid-template-columns:2fr 1fr;gap:16px">${card(chart, "100%")}${card("<h2>Average</h2><p>5.56 an order</p><p>Best on Friday</p><p>Lowest on Monday</p>", "100%")}</div></main>`);
      const list =
        page(`<main style="padding:24px"><h1>Members</h1><div style="display:grid;grid-template-columns:2fr 1fr;gap:16px;align-items:start">
      ${card(`<ul style="margin:0;padding:0;list-style:none;display:grid;gap:12px">${["Ann Lee", "Bo Chan", "Cy Diaz", "Di Roy", "Ed Fox"].map((n) => `<li>${n}</li>`).join("")}</ul>`, "auto")}${card("<h2>Roles</h2><p>Two</p>", "auto")}</div></main>`);
      const field = (l) => `<label style="display:grid;gap:4px">${l}<input style="height:36px"/></label>`;
      const settings =
        page(`<main style="padding:24px"><h1>Clinic</h1><div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start">
      ${card(field("Name") + field("Phone"), "auto")}${card(field("Opens") + field("Closes"), "auto")}</div></main>`);
      await check.withBrowser(async (browser) => {
        const [short, full, rows, form] = await Promise.all([
          check.checkFile(browser, write("short.html", board("420px"))),
          check.checkFile(browser, write("full.html", board("100vh"))),
          check.checkFile(browser, write("rows.html", list)),
          check.checkFile(browser, write("form.html", settings)),
        ]);
        expect(rules(short, "warning")).toContain("short-page");
        expect(rules(short, "error")).not.toContain("short-page");
        expect(rules(full)).not.toContain("short-page");
        expect(rules(rows)).not.toContain("short-page");
        expect(rules(form)).not.toContain("short-page");
        // filled by a card stretched around nothing is not filled
        expect(rules(full, "warning")).toContain("hollow-card");
      });
    },
  );

  it("asks for motion: controls that ease, and a calmer version for people who ask", { timeout: 60_000 }, async () => {
    const body = `<main style="padding:24px"><button>One</button> <button>Two</button> <button>Three</button></main>`;
    const ease = "button{transition:background 120ms,transform 120ms}";
    const calm = "@media (prefers-reduced-motion:reduce){button{transition:none}}";
    await check.withBrowser(async (browser) => {
      const [dead, moving, both] = await Promise.all(
        [
          ["", "dead"],
          [ease, "moving"],
          [ease + calm, "both"],
        ].map(([css, name]) => check.checkFile(browser, write(`motion-${name}.html`, page(body, css)))),
      );
      expect(rules(dead, "error")).toEqual(["no-motion"]);
      expect(rules(moving, "error")).toEqual(["no-reduced-motion"]);
      expect(rules(both, "error")).toEqual([]);
    });
  });

  it("sees a value that doesn't fit its field", { timeout: 60_000 }, async () => {
    const html = page(
      `<main style="padding:24px"><input aria-label="Date" value="27/12/2026" style="width:70px"></main>`,
    );
    await check.withBrowser(async (browser) => {
      const r = await check.checkFile(browser, write("field.html", html));
      expect(r.findings.find((f) => f.rule === "clipped-text")?.what).toContain("27/12/2026");
    });
  });

  it(
    "points out what needs a look: a title said twice, a boxed icon in a list, a block that hugs one side",
    { timeout: 60_000 },
    async () => {
      const row = `<div class="row" style="display:flex;justify-content:space-between;width:400px;padding:12px 0">Name<button class="ic" aria-label="More" style="width:32px;padding:0"><svg width="16" height="16"></svg></button></div>`;
      const html = page(
        `<nav aria-label="Breadcrumb" style="padding:12px">Home / Plugins</nav><main><h1 style="padding:0 24px">Plugins</h1><section style="max-width:900px;padding:24px">${row.repeat(3)}</section></main>`,
      );
      await check.withBrowser(async (browser) => {
        const r = await check.checkFile(browser, write("look.html", html));
        expect(rules(r, "warning")).toEqual(expect.arrayContaining(["boxed-icon", "not-centred", "title-twice"]));
      });
    },
  );

  it(
    "reads every page of a multi-page version, and leaves out the page bar and notes",
    { timeout: 60_000 },
    async () => {
      const html = page(
        `<nav class="pv-bar"><input type="radio" name="p" id="p1" checked><label for="p1" style="color:#ccc">One</label><input type="radio" name="p" id="p2"><label for="p2">Two</label></nav>
       <p data-mockup-note style="color:#ccc">A caption about the mockup</p>
       <section class="a">Fine</section><section class="b"><p style="color:#aaa">Only on page two</p></section>`,
        `section{display:none;padding:24px}body:has(#p1:checked) .a,body:has(#p2:checked) .b{display:block}.pv-bar{background:#fff}`,
      );
      await check.withBrowser(async (browser) => {
        const errors = (await check.checkFile(browser, write("pages.html", html))).findings.filter(
          (f) => f.level === "error",
        );
        expect(errors.map((f) => f.what)).toEqual([expect.stringContaining("Only on page two")]);
        expect(errors[0].at.every((a) => a.endsWith("page 2"))).toBe(true);
      });
    },
  );

  it(
    "walks an interactive version: a dead button, a slip inside a dialog, columns that jump",
    { timeout: 90_000 },
    async () => {
      const html = page(
        `<main style="padding:24px"><button id="dead">Export</button> <button id="open">Rename</button>
       <div class="tabs"><button class="t" data-w="80">All</button><button class="t" data-w="200">Mine</button></div>
       <table><thead><tr><th id="w" style="width:80px">Name</th><th>Owner</th></tr></thead><tbody><tr><td>a</td><td>b</td></tr></tbody></table>
       <div role="dialog" id="d" hidden><p style="color:#aaa">Pale words in the dialog</p></div></main>
       <script>open_ = document.getElementById("open"); open_.onclick = () => (d.hidden = false);
       document.querySelectorAll(".t").forEach((b) => (b.onclick = () => (w.style.width = b.dataset.w + "px")));</script>`,
      );
      await check.withBrowser(async (browser) => {
        const r = await check.checkFile(browser, write("walk.html", html), { interactive: true });
        const of = (rule) => r.findings.filter((f) => f.rule === rule);
        expect(of("does-nothing")[0].what).toContain("Export");
        expect(of("contrast")[0]).toMatchObject({ level: "error", at: [expect.stringContaining('after "Rename"')] });
        expect(of("columns-jump")[0].what).toContain("Owner");
        expect(r.walked.complete).toBe(true);
      });
    },
  );

  it(
    "sees a list that jumps when the panel beside it closes, and not one that moves with it",
    { timeout: 60_000 },
    async () => {
      const split = (css, wait) =>
        page(
          `<main class="s open"><div id="list" style="height:400px;background:#eee">List</div><aside id="p" style="height:400px"><button id="x">Close</button></aside></main>
         <script>x.onclick = () => { ${wait ? "p.style.opacity = 0;" : 's.classList.remove("open");'} setTimeout(() => { p.style.display = "none"; s.classList.remove("open"); }, ${wait ? 180 : 320}); }; const s = document.querySelector(".s");</script>`,
          `.s{display:grid;grid-template-columns:1fr 0px;overflow:clip}.s.open{grid-template-columns:1fr 400px}aside{width:400px}${css}`,
        );
      await check.withBrowser(async (browser) => {
        const [jumps, moves] = await Promise.all([
          check.checkFile(browser, write("jumps.html", split("", true)), { interactive: true }),
          check.checkFile(
            browser,
            write("moves.html", split(".s{transition:grid-template-columns 260ms ease-out}", false)),
            { interactive: true },
          ),
        ]);
        expect(jumps.findings.find((f) => f.rule === "layout-jump")?.what).toContain('"Close"');
        expect(rules(moves)).not.toContain("layout-jump");
      });
    },
  );

  it("sees typed words that a choice wipes from their field", { timeout: 60_000 }, async () => {
    const form = (wipes) =>
      page(
        `<main style="padding:24px"><button id="o">Reject batch</button><dialog id="d"><form method="dialog"><div role="group"><button type="button" class="r">Scorched</button><button type="button" class="r">Stalled</button></div><label for="n">Note</label><textarea id="n"></textarea><footer><button>Save</button></footer></form></dialog></main>
         <script>o.onclick = () => d.showModal(); document.querySelectorAll(".r").forEach((b) => (b.onclick = () => { b.style.fontWeight = 700; ${wipes ? 'n.value = "";' : ""} }));</script>`,
      );
    await check.withBrowser(async (browser) => {
      const [wiped, kept] = await Promise.all([
        check.checkFile(browser, write("wiped.html", form(true)), { interactive: true }),
        check.checkFile(browser, write("kept.html", form(false)), { interactive: true }),
      ]);
      expect(wiped.findings.find((f) => f.rule === "typed-lost")?.what).toContain('gone after choosing "Scorched"');
      expect(rules(kept)).not.toContain("typed-lost");
    });
    // a button that is there to empty the form: known by its name, or by emptying the fields already filled in too
    const order = (name, wipes) =>
      page(
        `<main style="padding:24px"><button id="o">New order</button><dialog id="d"><form><button type="button" id="c">${name}</button><label for="a">Job</label><input id="a" value="Flyers"><label for="b">Size</label><input id="b" value="A5"><label for="n">Note</label><input id="n"></form></dialog></main>
         <script>o.onclick = () => d.showModal(); c.onclick = () => { ${wipes}.forEach((f) => (f.value = "")); };</script>`,
      );
    await check.withBrowser(async (browser) => {
      const lost = async (file, html) =>
        rules(await check.checkFile(browser, write(file, html), { interactive: true })).includes("typed-lost");
      expect(
        await Promise.all([
          lost("empty-vi.html", order("Xóa hết", "[n]")),
          lost("empty-all.html", order("Tyhjennä", "[a, b, n]")),
          lost("provider.html", order("Provider", "[n]")),
        ]),
      ).toEqual([false, false, true]);
    });
  });

  it(
    "sees columns that run into each other, a name that differs and a button at its card's edge",
    { timeout: 60_000 },
    async () => {
      const html = page(
        `<main style="padding:24px">
        <div style="display:flex"><div>lot has 8.6</div><div>Brygga</div></div>
        <button aria-label="Who is at the screen"><b>Ingrid</b></button> <button aria-label="Mia, change person"><b>Mia</b></button>
        <section style="width:400px;height:160px;border:1px solid #888;border-radius:12px;padding:4px 24px"><div style="display:flex;justify-content:space-between"><p style="margin:20px 0">Some words</p><button style="height:40px;border:1px solid #333">Reject</button></div></section>
      </main>`,
      );
      await check.withBrowser(async (browser) => {
        const { findings } = await check.checkFile(browser, write("edges.html", html));
        const of = (rule) => findings.filter((f) => f.rule === rule).map((f) => f.what);
        expect(of("text-touches").join()).toContain("beside it");
        expect(of("name-differs")).toHaveLength(1);
        expect(of("name-differs")[0]).toContain("ingrid");
        expect(of("crowds-edge").join()).toContain('"Reject"');
      });
    },
  );

  it("sees a button that changes colour because something else closed", { timeout: 60_000 }, async () => {
    const html = page(
      `<main style="padding:24px"><button id="n">New rental</button> <button id="x">Close panel</button><aside id="p" style="height:300px;width:300px">Panel</aside></main>
       <script>x.onclick = () => { p.remove(); n.style.background = "#fc3"; };</script>`,
    );
    await check.withBrowser(async (browser) => {
      const r = await check.checkFile(browser, write("recolours.html", html), { interactive: true });
      expect(r.findings.find((f) => f.rule === "button-recolours")?.what).toContain('"New rental" changes colour');
    });
  });

  it("sees a menu that opens away from its button", { timeout: 60_000 }, async () => {
    const html = (place) =>
      page(
        `<main style="padding:24px"><button id="b" aria-haspopup="menu" aria-expanded="false" style="position:absolute;left:800px;top:400px">Filter</button>
         <div id="m" role="menu" hidden style="position:fixed;${place}"><button role="menuitem">Late</button><button role="menuitem">Paid</button></div></main>
         <script>b.onclick = () => { m.hidden = !m.hidden; b.setAttribute("aria-expanded", String(!m.hidden)); };</script>`,
      );
    const stray = (r) => r.findings.filter((f) => f.rule === "stray-menu");
    await check.withBrowser(async (browser) => {
      const [lost, beside] = await Promise.all([
        check.checkFile(browser, write("stray.html", html("left:0;top:6px")), { interactive: true }),
        check.checkFile(browser, write("beside.html", html("left:800px;top:430px")), { interactive: true }),
      ]);
      expect(stray(lost)[0]).toMatchObject({ level: "error" });
      expect(stray(lost)[0].what).toContain('"Filter"');
      expect(stray(beside)).toEqual([]);
    });
  });

  it("sees a list that is drawn again and blinks", { timeout: 60_000 }, async () => {
    const list = (again) =>
      page(
        `<main style="padding:24px"><button id="x">Close panel</button><ul id="l"></ul><aside id="p" style="height:300px;width:300px">Panel</aside></main>
         <script>const draw = () => (l.innerHTML = ["Ann","Bo","Cy","Di"].map((n) => "<li>" + n + " Lee</li>").join("")); draw();
         x.onclick = () => { p.remove(); ${again ? "setTimeout(draw, 150);" : ""} };</script>`,
        "li{animation:in 200ms}@keyframes in{from{opacity:0}}@media (prefers-reduced-motion:reduce){li{animation:none}}",
      );
    await check.withBrowser(async (browser) => {
      const [blinks, stays] = await Promise.all([
        check.checkFile(browser, write("blinks.html", list(true)), { interactive: true }),
        check.checkFile(browser, write("stays.html", list(false)), { interactive: true }),
      ]);
      expect(blinks.findings.find((f) => f.rule === "flash")?.what).toContain("Ann Lee");
      expect(rules(stays)).not.toContain("flash");
    });
  });

  it("sees a button whose text fades under the pointer", { timeout: 60_000 }, async () => {
    const one = (hover) =>
      page(
        `<main style="padding:40px"><button class="go">Send it</button></main>`,
        `.go{background:#b3500f;color:#fffaf2;border:0;transition:background .1s}.go:hover{background:${hover}}`,
      );
    await check.withBrowser(async (browser) => {
      const [bad, good] = await Promise.all(
        ["color-mix(in srgb, #b3500f 86%, #f6efe1)", "color-mix(in srgb, #b3500f 86%, #241a14)"].map((h, i) =>
          check.checkFile(browser, write(`fades-${i}.html`, one(h))),
        ),
      );
      expect(bad.findings.find((f) => f.rule === "hover-contrast")?.what).toMatch(/falls from 4\.\d+:1 to 3\.\d+:1/);
      expect(rules(good)).not.toContain("hover-contrast");
    });
  });

  it(
    "after the whole walk, presses only the pages that changed, and keeps what it found on the others",
    { timeout: 90_000 },
    async () => {
      const bar = `<nav class="pv-bar">${["Orders", "Rota", "Team"].map((n, i) => `<input type="radio" name="p" id="p${i}"${i ? "" : " checked"}><label for="p${i}">${n}</label>`).join("")}</nav>`;
      const nav = `<p><button class="go" data-p="0">Go to orders</button> <button class="go" data-p="1">Go to rota</button> <button class="go" data-p="2">Go to team</button></p>`;
      const product = (rota) =>
        page(
          `${bar}<main style="padding:24px">${nav}<section><h1>Orders</h1><button class="dead">Print</button></section>
           <section><h1>${rota}</h1><button class="on">Plan the week</button></section><section><h1>Team</h1><button class="on">Invite somebody</button></section></main>
           <script>const S=[...document.querySelectorAll("section")],R=[...document.querySelectorAll("[name=p]")];
           const show=()=>S.forEach((s,i)=>{s.hidden=!R[i].checked});R.forEach(r=>r.onchange=show);show();
           document.querySelectorAll(".go").forEach(b=>b.onclick=()=>R[b.dataset.p].click());
           document.querySelectorAll(".on").forEach(b=>b.onclick=()=>{b.textContent="Done"})</script>`,
          "button{transition:background 120ms}",
        );
      const first = write("product.html", product("Rota"));
      const out = path.join(dir, "sheets");
      await run("node", [script, first, "--interactive", "--out", out]).catch((e) => e);
      const whole = JSON.parse(fs.readFileSync(`${first}.check.json`, "utf8"));
      expect(whole.walks.map((w) => w.name)).toEqual(["Orders", "Rota", "Team"]);
      expect(whole.walked.earlier).toBeUndefined();
      expect(whole.walks[0].findings.some((f) => f.rule === "does-nothing" && f.what.includes("Print"))).toBe(true);
      // the navigation is pressed from the first page only: the others don't walk the product again
      expect(whole.walks.map((w) => w.clicks)).toEqual([4, 2, 2]); // its own button, then the "Done" it turns into
      expect(whole.sheets.map((s) => path.basename(s))).toEqual([
        "product-sheet-wide.png",
        "product-sheet-desktop.png",
        "product-sheet-phone.png",
      ]);
      for (const s of whole.sheets) expect(fs.existsSync(s)).toBe(true);

      // the next round is a new file: Rota reads differently, Team was changed where only a press shows it
      const next = write("product-2.html", product("Rota of the week"));
      await run("node", [script, next, "--quick", "--since", first]).catch((e) => e);
      const { stdout } = await run("node", [script, next, "--interactive", "--page", "team"]).catch((e) => e);
      const again = JSON.parse(fs.readFileSync(`${next}.check.json`, "utf8"));
      expect(again.walks.map((w) => Boolean(w.earlier))).toEqual([true, false, false]);
      expect(again.walked).toMatchObject({ complete: true, earlier: ["1 Orders"] });
      expect(again.findings.some((f) => f.rule === "does-nothing" && f.at.some((at) => at.includes("page 1")))).toBe(
        true,
      );
      expect(stdout).toContain("EARLIER  not pressed again, they open as they did when they were: page 1 Orders");
      await expect(run("node", [script, next, "--quick", "--page", "2"])).rejects.toThrow(/--page takes the pages/);
    },
  );

  it(
    "after a change of the stylesheet alone, presses by itself only what looks different or had an error",
    { timeout: 90_000 },
    async () => {
      const bar = `<nav class="pv-bar">${["Orders", "Rota", "Team"].map((n, i) => `<input type="radio" name="p" id="p${i}"${i ? "" : " checked"}><label for="p${i}">${n}</label>`).join("")}</nav>`;
      const product = (css, team = "Team") =>
        page(
          `${bar}<main style="padding:24px"><section><h1>Orders</h1><button>Print</button></section>
           <section><h1 class="rota">Rota</h1><button>Plan</button></section>
           <section><h1>${team}</h1><button id="ask">Invite</button><p id="late" hidden>Too pale to read</p></section></main>
           <script>const S=[...document.querySelectorAll("section")],R=[...document.querySelectorAll("[name=p]")];
           const show=()=>S.forEach((s,i)=>{s.hidden=!R[i].checked});R.forEach(r=>r.onchange=show);show();ask.onclick=()=>{late.hidden=false}</script>`,
          `button{transition:background 120ms}${css}`,
        );
      const file = write("restyled.html", product("#late{color:#bbb}"));
      const press = async (...more) => {
        await run("node", [script, file, "--interactive", ...more]).catch((e) => e);
        return JSON.parse(fs.readFileSync(`${file}.check.json`, "utf8")).walks.map((w) => Boolean(w.earlier));
      };
      expect(await press()).toEqual([false, false, false]);
      write("restyled.html", product("#late{color:#444}.rota{font-size:30px}"));
      expect(await press()).toEqual([true, false, false]); // Rota looks different, Team had the pale text
      expect(await press()).toEqual([true, true, true]);
      expect(await press("--page", "all")).toEqual([false, false, false]);
      write("restyled.html", product("#late{color:#444}.rota{font-size:30px}", "The team"));
      expect(await press()).toEqual([false, false, false]); // more than its look changed: anything may do something else
    },
  );

  it("sees a title and names squeezed on a tablet held sideways", { timeout: 60_000 }, async () => {
    const machines = (name) =>
      ["Press 1", "Press 2", name, "Folder"]
        .map((n) => `<article class="m"><h3>${n}</h3><b>11:05</b></article>`)
        .join("");
    const board = (title, controls, name) =>
      page(
        `<main style="padding:24px"><header style="display:flex;gap:16px;align-items:center"><h1 style="margin:0;font-size:28px;line-height:34px">${title}</h1><div role="group" style="flex:0 0 ${controls}px;height:44px;background:#eee"></div></header>
         <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px">${machines(name)}</div></main>`,
        "h3{margin:0;font-size:32px;line-height:36px}",
      );
    await check.withBrowser(async (browser) => {
      const [tight, roomy, badge] = await Promise.all([
        check.checkFile(browser, write("squeezed.html", board("Every machine today", 860, "Laminating unit"))),
        check.checkFile(browser, write("roomy.html", board("Machines right now", 300, "Cutter"))),
        check.checkFile(
          browser,
          write(
            "badge.html",
            board(`Cerrado run <small style="font-size:11px;vertical-align:4px">Done</small>`, 300, "Cutter"),
          ),
        ),
      ]);
      const title = tight.findings.find((f) => f.rule === "title-squeezed");
      expect(title).toMatchObject({ level: "error" });
      expect(title.what).toContain("breaks onto 3 lines beside the controls");
      expect(tight.findings.find((f) => f.rule === "name-breaks")?.what).toContain("1 of the 4 names");
      // on a phone they are squeezed for real: what counts here is the tablet
      const sideways = (r) =>
        r.findings.filter((f) => f.at.some((at) => at.startsWith("landscape"))).map((f) => f.rule);
      expect(sideways(tight)).toEqual(expect.arrayContaining(["title-squeezed", "name-breaks"]));
      for (const r of [roomy, badge])
        for (const x of ["title-squeezed", "name-breaks"]) expect(sideways(r)).not.toContain(x);
    });
  });

  it("says what a walk had no time for", () => {
    const report = (walked) => ({ file: "a.html", findings: [], interactive: true, walked });
    const cut = check.describe(report({ clicks: 105, screens: 89, complete: false, left: ["New course", "Undo"] }));
    expect(cut).toContain(
      'NOT FINISHED  time ran out after 105 presses and 89 screens; 2 more were never tried: "New course", "Undo"',
    );
    expect(cut).toContain("--minutes");
    expect(check.describe(report({ clicks: 9, screens: 3, complete: true, left: [] }))).not.toContain("NOT FINISHED");
  });

  it("sees a title that stands beside its figures", { timeout: 60_000 }, async () => {
    const table = (arrow) =>
      page(
        `<main style="padding:40px"><div style="border-radius:12px;border:1px solid #ddd;width:700px"><table style="width:100%;border-spacing:0"><thead><tr><th style="text-align:left">Name</th><th class="r"><button>Seats${arrow}</button></th></tr></thead><tbody>${[4, 64, 128, 9].map((n) => `<tr><td>Customer ${n}</td><td class="r">${n}</td></tr>`).join("")}</tbody></table></div></main>`,
        ".r{text-align:right}td,th{padding:10px 24px}th button{border:0;background:none;padding:0;font:inherit}svg{width:14px;height:14px;margin-left:4px}",
      );
    const svg = (o) => `<svg style="opacity:${o}" viewBox="0 0 24 24"><path d="M12 4v16" stroke="#000"/></svg>`;
    await check.withBrowser(async (browser) => {
      const [hidden, drawn, plain] = await Promise.all(
        [svg(0), svg(1), ""].map((x, i) => check.checkFile(browser, write(`titles-${i}.html`, table(x)))),
      );
      expect(hidden.findings.find((f) => f.rule === "title-off-column")?.what).toContain("18px to the right");
      expect(rules(drawn)).not.toContain("title-off-column");
      expect(rules(plain)).not.toContain("title-off-column");
    });
  });

  it("takes another page with some of the same names for what it is", { timeout: 60_000 }, async () => {
    const names = ["Ann", "Bo", "Cy", "Di"].map((n) => `<li>${n} Lee</li>`).join("");
    const html = page(
      `<main style="padding:24px"><button id="x">People</button><section id="a"><h1>Today</h1><ul>${names}</ul></section><section id="b" hidden><h1>People</h1><ul>${names}</ul></section></main>
       <script>x.onclick = () => { a.style.opacity = 0; setTimeout(() => { a.hidden = true; b.hidden = false; b.animate([{ opacity: 0 }, { opacity: 1 }], 200); }, 150); };</script>`,
      "section{transition:opacity 120ms}@media (prefers-reduced-motion:reduce){section{transition:none}}",
    );
    await check.withBrowser(async (browser) => {
      const r = await check.checkFile(browser, write("pages.html", html), { interactive: true });
      expect(rules(r)).not.toContain("flash");
    });
  });

  it("looks at a running page without changing anything there", { timeout: 60_000 }, async () => {
    const hits = [];
    const server = http.createServer((req, res) => {
      hits.push(`${req.method} ${req.url}`);
      res.setHeader("content-type", "text/html");
      res.setHeader("content-security-policy", "style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src *");
      res.end(
        page(
          `<main style="padding:24px"><p id="p"></p><button onclick="fetch('/pressed')">Delete everything</button></main>
           <script>p.textContent = "Drawn by script"; p.style.color = "#aaa"; fetch("/save", { method: "POST" }).catch(() => {});</script>`,
        ),
      );
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${server.address().port}/settings`;
    const cli = (...args) =>
      run(process.execPath, [script, ...args]).then(
        (r) => ({ code: 0, ...r }),
        (e) => e,
      );
    try {
      const r = await cli(url, "--out", dir);
      expect(r.code).toBe(1);
      expect(r.stdout).toContain('contrast: "Drawn by script"');
      expect(fs.readdirSync(dir).some((f) => /settings\.check\.json$/.test(f))).toBe(true);
      expect(hits.length).toBeGreaterThan(0);
      expect(hits.filter((h) => /POST|pressed/.test(h))).toEqual([]);
      expect((await cli(url)).code).toBe(3); // nowhere to write
      expect((await cli(url, "--out", dir, "--interactive")).stderr).toContain("only looked at");
      expect((await cli("https://example.com/", "--out", dir)).stderr).toContain("isn't on this machine");
    } finally {
      server.close();
    }
  });

  it("writes a report beside the file, with its sha256; a reason closes an error", { timeout: 60_000 }, async () => {
    const file = write("cli.html", page(`<p style="color:#aaa;padding:24px">Too pale to read</p>`));
    const cli = (...args) =>
      run(process.execPath, [script, file, ...args]).then(
        (r) => ({ code: 0, ...r }),
        (e) => e,
      );
    const first = await cli();
    expect(first.code).toBe(1);
    expect(first.stdout).toContain("1 open error");
    const report = () => JSON.parse(fs.readFileSync(check.reportFile(file), "utf8"));
    expect(report().files["cli.html"]).toBe(crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex"));
    expect((await cli("--accept", "contrast: the owner asked for this grey")).code).toBe(0);
    expect(report().findings[0].accepted).toBe("the owner asked for this grey");
    expect((await cli("--accept", "contrast .other: not this one")).code).toBe(1); // a reason for another element
    expect((await cli("--accept", "contrast")).code).toBe(3);
  });
});
