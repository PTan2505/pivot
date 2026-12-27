// The check a mockup passes before the owner sees it (plugin/skills/design/scripts/mockup-check.mjs), in PIVOT's own
// Chromium, like motion-qa.test.mjs: each slip is drawn on purpose, next to a page that has none.
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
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
const page = (body, css = "") =>
  `<!doctype html><html><head><style>${BASE}${css}</style></head><body>${body}</body></html>`;
const write = (name, html) => {
  const file = path.join(dir, name);
  fs.writeFileSync(file, html);
  return file;
};
const rules = (r, level) =>
  [...new Set(r.findings.filter((f) => !level || f.level === level).map((f) => f.rule))].sort();

const CLEAN = page(
  `<main style="padding:24px"><h1>Members</h1><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><input aria-label="Search" placeholder="Search"><button>Invite</button></div>
   <ul style="list-style:none;padding:0;display:grid;gap:16px"><li>Ann Lee</li><li>Bo Chan</li><li>Cy Diaz</li></ul></main>`,
);

describe("mockup-check", () => {
  it("finds each slip in a static version, and nothing wrong on a clean one", { timeout: 60_000 }, async () => {
    const slips = {
      "sideways-scroll": `<div style="width:2000px;height:20px;background:#ddd"></div>`,
      "mixed-radius": `<div style="display:flex;gap:8px;align-items:center"><input aria-label="a"><input aria-label="b" style="border-radius:18px"></div>`,
      "mixed-height": `<div style="display:flex;gap:8px;align-items:center"><button>One</button><button style="height:32px">Two</button></div>`,
      "uneven-gaps": `<div style="display:flex"><p class="c">One</p><p class="c" style="margin-left:8px">Two</p><p class="c" style="margin-left:14px">Three</p></div>`,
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
    "points out what needs a look: a title said twice, a boxed icon in a list, content that hugs one side",
    { timeout: 60_000 },
    async () => {
      const row = `<div class="row" style="display:flex;justify-content:space-between;width:400px;padding:12px 0">Name<button class="ic" aria-label="More" style="width:32px;padding:0"><svg width="16" height="16"></svg></button></div>`;
      const html = page(
        `<nav aria-label="Breadcrumb" style="padding:12px">Home / Plugins</nav><main><section style="max-width:900px;padding:24px"><h1>Plugins</h1>${row.repeat(3)}</section></main>`,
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
