// save_design_mockups takes only versions that passed the mockup check (docs/pivot-skills-plan.md, Phase 1).
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PivotWriter } from "../src/source";
import { runTool } from "../src/tools";
import { WRITE_TOOLS } from "../src/write-tools";

const save = WRITE_TOOLS.find((t) => t.name === "save_design_mockups")!;
const ID = "11111111-2222-4333-8444-555555555555";
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const HTML = "<!doctype html><p>One</p>";
let dir: string;
let n = 0;
beforeAll(async () => void (dir = await fs.mkdtemp(path.join(os.tmpdir(), "pivot-checked-"))));
afterAll(() => fs.rm(dir, { recursive: true, force: true }));

/** A mockup file with the report the check would have left beside it. */
async function mockup(report?: Record<string, unknown> | null, html = HTML) {
  const file = path.join(dir, `m${++n}.html`);
  await fs.writeFile(file, html);
  if (report !== null)
    await fs.writeFile(
      `${file}.check.json`,
      JSON.stringify({
        tool: "mockup-check",
        files: { [path.basename(file)]: sha(html) },
        interactive: false,
        findings: [],
        ...report,
      }),
    );
  return file;
}
async function run(
  mockups: Record<string, unknown>[],
  mockupCheck: string | undefined = "/skill/scripts/mockup-check.mjs",
) {
  const saved: unknown[] = [];
  const source = {
    saveDesignBrief: async () => null, // what makes a source a writer
    appUrl: "http://127.0.0.1:4400",
    mockupCheck,
    saveDesignMockups: async (_: string, body: unknown) => (saved.push(body), { round: 1, ids: [ID], created: true }),
  } as unknown as PivotWriter;
  const res = await runTool(save, source as never, { sessionId: ID, mockups });
  return { saved, out: (res.content[0] as { text: string }).text, res };
}
const error = (extra = {}) => ({
  rule: "contrast",
  level: "error",
  what: '"Late": 3.2:1',
  selector: "p.det",
  ...extra,
});

describe("a round needs its mockup check", () => {
  it("saves versions that passed, and passes on what was accepted", async () => {
    const plain = await run([{ title: "A", path: await mockup() }]);
    expect(plain.saved).toHaveLength(1);
    expect(plain.out).not.toMatch(/NOT CHECKED|left on purpose/);
    const kept = await mockup({
      findings: [error({ accepted: "the owner's own grey" }), { rule: "tight-cards", level: "warning" }],
    });
    const r = await run([{ title: "A", path: kept }]);
    expect(r.saved).toHaveLength(1);
    expect(r.out).toContain(
      "Errors left on purpose; tell the user each one: version 1, contrast: the owner's own grey.",
    );
    expect(r.res.structuredContent).toMatchObject({ checks: [{ warnings: 1, accepted: [{ rule: "contrast" }] }] });
  });

  it("saves a version whose walk ran out of time, and says what nobody tried", async () => {
    const walked = { clicks: 105, screens: 89, complete: false, left: ["New course", "Undo"] };
    const path = await mockup({ interactive: true, walked });
    const cut = await run([{ title: "A", path, interactive: true }]);
    expect(cut.saved).toHaveLength(1);
    expect(cut.out).toContain("ONLY PARTLY CHECKED");
    expect(cut.out).toContain('version 1: 2 left, such as "New course", "Undo"');
    const done = await mockup({ interactive: true, walked: { complete: true, left: [] } });
    expect((await run([{ title: "A", path: done, interactive: true }])).out).not.toContain("PARTLY");
  });

  it("says which pages were only pressed on an earlier draft", async () => {
    const walked = { complete: true, left: [], earlier: ["2 Rota", "3 Team"] };
    const r = await run([{ title: "A", path: await mockup({ interactive: true, walked }), interactive: true }]);
    expect(r.saved).toHaveLength(1);
    expect(r.out).toContain(
      "Pressed on an earlier draft, not again (they open the same): version 1: page 2 Rota, page 3 Team",
    );
  });

  it("refuses the whole round and names each reason and the command", async () => {
    const edited = await mockup();
    await fs.writeFile(edited, HTML + "<p>later</p>");
    const r = await run([
      { title: "Never checked", path: await mockup(null) },
      { title: "Edited since", path: edited },
      { title: "Open errors", path: await mockup({ findings: [error()] }) },
      { title: "Checked as static", path: await mockup(), interactive: true },
      { title: "No file", html: HTML },
      { title: "Fine", path: await mockup() },
      { title: "Quick only", path: await mockup({ quick: true }) },
    ]);
    expect(r.saved).toHaveLength(0);
    expect(r.out).toContain("Version 7: it only had a quick check");
    expect(r.res.isError).toBe(true);
    expect(r.out).toContain("Version 1: it hasn't been checked.");
    expect(r.out).toMatch(/Version 2: m\d+\.html changed after it was checked\./);
    expect(r.out).toContain('Version 3: 1 open error: contrast ("Late": 3.2:1).');
    expect(r.out).toContain("Version 4: it was checked without --interactive");
    expect(r.out).toContain("Version 5: save it as an .html file");
    expect(r.out).not.toContain("Version 6");
    expect(r.out).toContain('node "/skill/scripts/mockup-check.mjs"');
  });

  it("notices a changed stylesheet, not only a changed page", async () => {
    await fs.writeFile(path.join(dir, "site.css"), "p{color:red}");
    const html = '<!doctype html><link rel="stylesheet" href="site.css"><p>One</p>';
    const file = await mockup(null, html);
    const files = { [path.basename(file)]: sha(html), "site.css": sha("p{color:red}") };
    await fs.writeFile(
      `${file}.check.json`,
      JSON.stringify({ tool: "mockup-check", files, interactive: false, findings: [] }),
    );
    expect((await run([{ title: "A", path: file }])).saved).toHaveLength(1);
    await fs.writeFile(path.join(dir, "site.css"), "p{color:blue}");
    expect((await run([{ title: "A", path: file }])).out).toContain("site.css changed after it was checked");
  });

  it("saves a version the browser couldn't check, and says so", async () => {
    const r = await run([
      { title: "A", path: await mockup({ failed: "Chromium isn't installed", findings: undefined }) },
    ]);
    expect(r.saved).toHaveLength(1);
    expect(r.out).toContain("NOT CHECKED, the check couldn't run: version 1 (Chromium isn't installed)");
  });

  it("asks for nothing where the script isn't there (a server without the plugin)", async () => {
    const source = await run([{ title: "A", html: HTML }], "");
    expect(source.saved).toHaveLength(1);
  });
});
