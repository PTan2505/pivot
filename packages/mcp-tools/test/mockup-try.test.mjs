// The task tool (plugin/skills/design/scripts/mockup-try.mjs) on a small console, in PIVOT's own Chromium.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const script = path.resolve(import.meta.dirname, "../../../plugin/skills/design/scripts/mockup-try.mjs");
const run = promisify(execFile);
let dir;
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "mockup-try-"));
  fs.writeFileSync(
    path.join(dir, "console.html"),
    `<!doctype html><nav class="pv-bar"><input type="radio" name="p" id="a" checked><label for="a">Orders</label><input type="radio" name="p" id="b"><label for="b">Team</label></nav>
     <main id="orders"><button id="open">Remove</button><p id="n">0 removed</p></main><main id="team" hidden>Nobody yet</main>
     <dialog id="d"><label>Why <input id="why"></label><button id="yes">Remove</button></dialog>
     <script>let n=0;b.onchange=()=>{orders.hidden=true;team.hidden=false};open.onclick=()=>d.showModal();
     document.getElementById("open").onclick=()=>d.showModal();
     yes.onclick=()=>{if(!d.open||!why.value)return;d.close();document.getElementById("n").textContent=++n+" removed: "+why.value}</script>`,
  );
  fs.writeFileSync(
    path.join(dir, "tries.mjs"),
    `export default [
      { name: "Removes once", page: "Orders", run: async (t) => {
          await t.press("Remove"); await t.shot("the question"); await t.fill("Why", "left"); await t.press("Remove", { twice: true });
          await t.sees("1 removed: left"); t.equal(await t.text("#n"), "1 removed: left"); } },
      { name: "Team on a phone", page: 2, width: 390, height: 844, run: async (t) => { await t.sees("Nobody yet"); await t.hides("Remove"); } },
      { name: "Wrong on purpose", run: async (t) => { await t.press("Archive"); } },
      { name: "A broken page", run: async (t) => { await t.page.evaluate(() => setTimeout(() => { throw new Error("oops") })); await t.sees("0 removed"); await t.page.waitForTimeout(50); } },
    ];`,
  );
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("mockup-try", () => {
  const go = (...args) =>
    run("node", [script, path.join(dir, "console.html"), path.join(dir, "tries.mjs"), ...args]).then(
      (r) => ({ code: 0, ...r }),
      (e) => e,
    );

  it("does each task on its own copy, says why one failed, and joins the pictures", { timeout: 60_000 }, async () => {
    const out = path.join(dir, "out");
    const r = await go("--out", out);
    expect(r.code).toBe(1);
    expect(r.stdout).toContain("ok    Removes once");
    expect(r.stdout).toContain("ok    Team on a phone");
    expect(r.stdout).toContain('FAIL  Wrong on purpose: nothing to press called "Archive"');
    expect(r.stdout).toContain("FAIL  A broken page: the page threw: oops");
    expect(r.stdout).toContain("2 of 4 passed");
    expect(fs.readdirSync(out).sort()).toEqual([
      "tries.png",
      "try-01-1.png",
      "try-01-2.png",
      "try-02-1.png",
      "try-03-1.png",
      "try-04-1.png",
    ]);
  });

  it("does one task by its name", { timeout: 60_000 }, async () => {
    const r = await go("--only", "phone");
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("1 of 1 passed");
    expect((await go("--only", "nothing")).code).toBe(3);
  });
});
