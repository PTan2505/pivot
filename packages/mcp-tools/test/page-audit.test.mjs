// The audit of a built page (plugin/skills/design/scripts/page-audit.mjs), in PIVOT's own Chromium: each fault is made
// on purpose, next to a page that has none.
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const scripts = path.resolve(import.meta.dirname, "../../../plugin/skills/design/scripts");
let dir, server, origin, audit, describeReport, handWritten, withBrowser;
const writes = [];

const page = (body, { css = "", head = "<title>Orders</title>", lang = ' lang="en"' } = {}) =>
  `<!doctype html><html${lang}><head>${head}<meta name="viewport" content="width=device-width"><style>
  *{box-sizing:border-box}body{margin:0;font:14px/20px sans-serif;color:#111;background:#fff}main{padding:24px}
  a,button{color:inherit}${css}</style></head><body><main>${body}</main></body></html>`;

const PAGES = {
  "/clean": page(
    `<h1>Orders</h1><h2>Late</h2><label>Search <input></label> <button>Save</button> <a href="#a">All orders</a>
     <button aria-label="Ann Lee, owner"><span>AL</span> <span>Ann Lee</span></button>
     <div role="tablist"><button role="tab" aria-selected="true">One</button><button role="tab" tabindex="-1">Two</button></div>
     <label><input type="radio" name="s" checked> Small</label><label><input type="radio" name="s"> Large</label>
     <dialog aria-labelledby="later">Closed</dialog>`,
    { css: ":root{color-scheme:light dark}@media(prefers-color-scheme:dark){body{color:#eee;background:#111}}" },
  ),
  "/faults": page(
    `<h2>Orders</h2><h4>Late</h4><button class="quiet">Save</button><button class="icon"><svg width="16" height="16"></svg></button>
     <input placeholder="Search"><div class="row" id="open">Open the order</div><a href="#x" tabindex="-1">Hidden away</a>
     <button aria-label="Answered by">Ines</button><div class="wide"></div><p class="box">Total this month</p>
     <div style="position:relative"><button>Under</button><div class="lid"></div></div>
     <a href="#h"><img src="/dot.gif" width="40" height="40"></a><div aria-hidden="true"><button>Ghost</button></div>
     <div class="spin"></div><script>open.addEventListener("click",()=>{})</script>`.replace(
      "open.add",
      'document.getElementById("open").add',
    ),
    {
      lang: "",
      css: `.quiet:focus{outline:none}.row{cursor:pointer}.wide{width:700px;height:40px}.box{height:20px;width:125px;overflow:hidden}
        .lid{position:absolute;inset:0;background:#ddd}@keyframes s{to{rotate:360deg}}.spin{width:20px;height:20px;animation:s 1s linear infinite}`,
    },
  ),
  "/trap": page(
    `<h1>Notes</h1><button>Before</button><textarea aria-label="Notes" onkeydown="if(event.key==='Tab')event.preventDefault()"></textarea><button>After</button>`,
  ),
  "/modal": page(
    `<h1>Orders</h1><button>Behind</button><dialog id="d" aria-label="Edit"><button>One</button><button>Two</button></dialog><script>document.getElementById("d").showModal()</script>`,
  ),
  "/dark": page(`<h1>Orders</h1><div class="card">A card with text</div><p class="dim">Dim text</p>`, {
    css: `.card{background:#fff;padding:24px;height:120px;color:#111}@media(prefers-color-scheme:dark){body{background:#111;color:#eee}.dim{color:#444}}`,
  }),
  "/said-only": page(
    `<h1 class="sr-only">Orders</h1><h2>Late</h2><h3 class="clipped">This week</h3><h4>Monday</h4><p>Nothing is late.</p>`,
    {
      css: `.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border-width:0}
        .clipped{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0,0,0,0)}`,
    },
  ),
  "/not-said": page(
    `<h1 style="display:none">None</h1><h1 style="visibility:hidden">Invisible</h1><h1 hidden>Hidden</h1><div inert><h1>Inert</h1></div>
     <div aria-hidden="true"><h1>Kept from screen readers</h1></div><h1></h1><h2>Late</h2>`,
  ),
  "/heavy": page(
    `<h1>Orders</h1><div id="late"></div><p style="height:400px;background:#eee">Rows</p><script src="/big.js"></script><script src="/gone.js"></script><script>
     fetch("/api/save",{method:"POST"}).catch(()=>{});setTimeout(()=>setInterval(()=>fetch("/api/ping"),500),1500);
     setTimeout(()=>{document.getElementById("late").style.height="500px"},150);undefined_thing()</script>`,
  ),
};

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "page-audit-"));
  ({ audit, describe: describeReport, handWritten } = await import(path.join(scripts, "page-audit.mjs")));
  ({ withBrowser } = await import(path.join(scripts, "mockup-check.mjs")));
  const big = `globalThis.x="${crypto.randomBytes(420 * 1024).toString("base64")}"`;
  server = http.createServer((req, res) => {
    const url = req.url.split("?")[0];
    if (req.method !== "GET") writes.push(`${req.method} ${url}`);
    if (PAGES[url]) return res.writeHead(200, { "content-type": "text/html" }).end(PAGES[url]);
    if (url === "/big.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(big);
    if (url === "/dot.gif")
      return res
        .writeHead(200, { "content-type": "image/gif" })
        .end(Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64"));
    if (url === "/api/ping") return res.writeHead(200).end("{}");
    res.writeHead(404).end();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  origin = `http://127.0.0.1:${server.address().port}`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  fs.rmSync(dir, { recursive: true, force: true });
});

const run = (url, options = {}) =>
  withBrowser((b) => audit(b, `${origin}${url}`, { out: dir, timed: false, ...options }), [origin]);
const rules = (r, level) =>
  [...new Set(r.findings.filter((f) => !level || f.level === level).map((f) => f.rule))].sort();

describe.concurrent("page-audit", { timeout: 90_000 }, () => {
  it("finds nothing on a page that has nothing wrong, and says what it couldn't check", async () => {
    const r = await run("/clean");
    expect(r.findings).toEqual([]);
    expect(r.themes).toEqual(["light", "dark"]);
    // tabs and radios are one stop each, with arrows inside
    expect(r.stops).toBe(6);
    expect(r.unchecked.join("\n")).toMatch(/a real screen reader[\s\S]*nothing was pressed[\s\S]*speed/);
    expect(fs.existsSync(path.join(dir, `${new URL(origin).port}-clean-tab-order.png`))).toBe(true);
  });

  it("finds what a keyboard, a screen reader, a zoomed page and calm eyes would stumble over", async () => {
    const r = await run("/faults");
    expect(rules(r, "error")).toEqual([
      "focus-covered",
      "hidden-control",
      "mouse-only",
      "no-alt",
      "no-focus-ring",
      "no-lang",
      "no-name",
      "not-reachable",
      "too-wide-at-320",
    ]);
    expect(rules(r, "warning")).toEqual([
      "cut-when-spaced",
      "heading-skips",
      "never-rests",
      "no-h1",
      "placeholder-only",
      "said-differently",
    ]);
    expect(describeReport({ file: "faults", ...r })).toMatch(/keyboard\s+4 must/);
  });

  it("counts a heading only screen readers get, and none they don't", async () => {
    const [saidOnly, notSaid] = await Promise.all([run("/said-only"), run("/not-said")]);
    expect(rules(saidOnly)).not.toContain("no-h1");
    expect(rules(saidOnly)).not.toContain("heading-skips");
    expect(rules(notSaid)).toContain("no-h1");
  });

  it("knows a field that keeps the keyboard from a dialog that is meant to", async () => {
    const [trap, modal] = await Promise.all([run("/trap"), run("/modal")]);
    expect(rules(trap, "error")).toEqual(["keyboard-trap"]);
    expect(modal.findings.filter((f) => f.area === "keyboard")).toEqual([]);
  });

  it("reads the dark page too, and what stayed light on it", async () => {
    const r = await run("/dark");
    expect(rules(r)).toEqual(["contrast", "no-color-scheme", "stays-light"]);
    expect(r.findings.find((f) => f.rule === "contrast").at).toEqual(["dark"]);
  });

  it("measures the wait and what the page does by itself, and lets no write through", async () => {
    const r = await run("/heavy", { timed: true });
    expect(rules(r)).toEqual(
      expect.arrayContaining(["asks-nonstop", "failed-request", "jumps-while-loading", "much-script", "page-error"]),
    );
    expect(r.speed.phone.lcp).toBeGreaterThan(r.speed["slow laptop"].lcp);
    expect(r.unchecked.join("\n")).toContain("POST /api/save");
    expect(writes).toEqual([]);
  });

  it("finds colours written by hand, not tokens, comments, links or see-through veils", () => {
    const src = path.join(dir, "src");
    fs.mkdirSync(path.join(src, "node_modules"), { recursive: true });
    fs.writeFileSync(path.join(src, "theme.css"), ":root{--brand:#0055ff;--ink:#111}/* #abcdef */");
    fs.writeFileSync(path.join(src, "app.css"), ".a{color:#0055ff}.b{background:rgb(0 0 0 / .1)}.c{color:#123456}");
    fs.writeFileSync(path.join(src, "App.tsx"), 'export const A = () => <a href="#add">Add</a>;');
    fs.writeFileSync(path.join(src, "node_modules", "x.css"), ".x{color:#fff}");
    const r = handWritten(src);
    expect(r).toMatchObject({ tokens: 2, files: 3 });
    expect(r.uses).toEqual([{ file: "app.css", count: 2, known: ["#0055ff is --brand"] }]);
  });
});
