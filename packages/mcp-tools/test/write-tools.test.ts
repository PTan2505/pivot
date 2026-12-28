import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inlineMockup } from "../src/mockups";
import type { PivotSource, PivotWriter } from "../src/source";
import { runTool, TOOLS } from "../src/tools";
import { WRITE_TOOLS } from "../src/write-tools";

const ID = "11111111-2222-4333-8444-555555555555";
const tool = (name: string) => WRITE_TOOLS.find((t) => t.name === name)!;

const reader: PivotSource = {
  search: async () => ({ results: [], total: 0, nextCursor: null, sort: "relevance" }),
  getResource: async () => null,
  listTags: async () => [],
  listCollections: async () => [
    { id: "c1", name: "Pricing pages", description: "", count: 1, createdAt: "", updatedAt: "" },
  ],
  counts: async () => ({}),
  listSources: async () => [],
  agentImage: async () => ({ data: Buffer.alloc(0), mimeType: "image/jpeg", width: 0, height: 0 }),
  agentSlices: async () => ({ slices: [], total: 0, pageWidth: 0, pageHeight: 0 }),
};

function writerSource() {
  const calls: { method: string; args: unknown[] }[] = [];
  const rec =
    <T>(method: string, value: T) =>
    async (...args: unknown[]) => {
      calls.push({ method, args });
      return value;
    };
  const writer: PivotWriter = {
    saveDesignBrief: rec("saveDesignBrief", { sessionId: ID, snapshotId: "s1", created: true, duplicate: false }),
    recordDesignDecision: rec("recordDesignDecision", { id: "d1" }),
    recordDesignQa: rec("recordDesignQa", { id: "qa1" }),
    saveDesignMockups: rec("saveDesignMockups", { round: 2, ids: ["m1", "m2"], created: true }),
    appUrl: "http://127.0.0.1:4321",
    getDesignSession: rec("getDesignSession", null),
    setDesignStatus: rec("setDesignStatus", null as never),
    listDesignSessions: rec("listDesignSessions", []),
    addSuggestions: rec("addSuggestions", {
      added: [
        {
          id: "x",
          resourceId: ID,
          kind: "facet" as const,
          value: { kind: "visualStyle", name: "Dark", existing: true },
          reason: "",
          source: "agent",
          status: "pending" as const,
          createdAt: "",
        },
      ],
      skipped: [{ kind: "title", value: {}, why: "already suggested" }],
    }),
    annotate: rec("annotate", { line: "agent (2026-11-01): ok" }),
    saveReference: rec("saveReference", { id: ID, path: `/r/${ID}`, title: "Linear" }),
  };
  return { source: { ...reader, ...writer }, calls };
}

describe("PIVOT MCP write tools", () => {
  it("are the design and library tools of the writer (thirteen writes, three reads), and the design ones say briefs stay out of the repo", () => {
    expect(WRITE_TOOLS.map((t) => t.name)).toEqual([
      "save_design_brief",
      "record_design_decision",
      "record_design_qa",
      "save_design_mockups",
      "record_chat_approval",
      "set_design_status",
      "get_design_session",
      "get_feedback_images",
      "propose_references",
      "select_references",
      "suggest_metadata",
      "annotate_reference",
      "save_reference",
      "save_component",
      "get_saved_component",
      "save_my_design",
      "get_my_design",
    ]);
    for (const name of [
      "save_design_brief",
      "record_design_decision",
      "save_design_mockups",
      "propose_references",
      "select_references",
    ]) {
      expect(tool(name).description).toMatch(/never write them into the project's repository/);
    }
    expect(tool("record_design_decision").description).toMatch(
      /doesn't record approvals: when the user approves a version in the chat, use record_chat_approval/,
    );
    expect(tool("suggest_metadata").description).toMatch(/never change the reference by themselves/);
  });

  it("refuse on a read-only connection instead of pretending to save", async () => {
    const res = await runTool(tool("save_design_brief"), reader, {
      milestone: "initial",
      title: "x",
      markdown: "# brief",
    });
    expect(res.isError).toBe(true);
    expect(res.content[0]).toMatchObject({ text: expect.stringMatching(/^read_only: .*Nothing was saved/) });
  });

  it("save_design_brief opens a session on the first brief and reports its id", async () => {
    const { source, calls } = writerSource();
    const res = await runTool(tool("save_design_brief"), source, {
      milestone: "initial",
      title: "Ledgerly pricing",
      markdown: "## Brief",
      referenceIds: [ID],
    });
    expect(res.content[0]).toMatchObject({ text: expect.stringMatching(/opened a design session\. sessionId/) });
    expect(calls[0]).toMatchObject({ method: "saveDesignBrief" });
  });

  it("validate inputs (milestone, decision kind, ids)", async () => {
    const { source } = writerSource();
    expect(
      (await runTool(tool("save_design_brief"), source, { milestone: "final", title: "x", markdown: "y" })).isError,
    ).toBe(true);
    expect(
      (await runTool(tool("record_design_decision"), source, { sessionId: ID, kind: "maybe", summary: "x" })).isError,
    ).toBe(true);
    expect((await runTool(tool("annotate_reference"), source, { id: "nope", note: "x" })).isError).toBe(true);
  });

  it("record_design_decision can't record an approval: it never reaches PIVOT", async () => {
    const { source, calls } = writerSource();
    const M = "22222222-3333-4444-8555-666666666666";
    const res = await runTool(tool("record_design_decision"), source, {
      sessionId: ID,
      kind: "approval",
      summary: "The user approved version 2",
      mockupId: M,
      mockupDigest: "0123456789ab",
    });
    expect(res.isError).toBe(true);
    expect(calls).toEqual([]);
  });

  it("record_design_decision records a deviation bound to a version, and checks the binding's form", async () => {
    const { source, calls } = writerSource();
    const M = "22222222-3333-4444-8555-666666666666";
    const res = await runTool(tool("record_design_decision"), source, {
      sessionId: ID,
      kind: "deviation",
      summary: "QA: the hero lost its entrance",
      mockupId: M,
      mockupDigest: "0123456789ab",
    });
    expect(calls[0]).toMatchObject({
      method: "recordDesignDecision",
      args: [ID, { kind: "deviation", mockupId: M, mockupDigest: "0123456789ab" }],
    });
    expect(res.structuredContent).toMatchObject({ mockupId: M });
    for (const bad of [
      { mockupId: "m1" },
      { mockupId: M, mockupDigest: "short" },
      { mockupId: M, mockupDigest: "zz".repeat(8) },
    ])
      expect(
        (
          await runTool(tool("record_design_decision"), source, {
            sessionId: ID,
            kind: "deviation",
            summary: "x",
            ...bad,
          })
        ).isError,
        JSON.stringify(bad),
      ).toBe(true);
  });

  it("get_design_session shows each version's id and digest, and whether an approval still matches it", async () => {
    const { source } = writerSource();
    const digest = "a".repeat(64);
    const session = (status: "bound" | "changed" | "missing", currentApprovalId: string | null = "d1") =>
      ({
        id: ID,
        currentApprovalId,
        approvalResetAt: null,
        title: "Billing",
        targetProject: "",
        surface: "",
        status: "approved",
        createdAt: "",
        updatedAt: "",
        snapshots: [],
        decisions: [
          {
            id: "d1",
            sessionId: ID,
            kind: "approval",
            summary: "Owner approved version 1",
            direction: "Version 1: One (round 1)",
            details: "",
            source: "owner",
            binding: { mockupId: "m1", digest, status },
            createdAt: "",
          },
        ],
        mockups: [
          {
            id: "m1",
            sessionId: ID,
            snapshotId: null,
            round: 1,
            n: 1,
            title: "One",
            interactive: false,
            digest,
            createdAt: "",
          },
        ],
      }) as never;
    source.getDesignSession = async () => session("bound");
    const t = (r: Awaited<ReturnType<typeof runTool>>) => (r.content[0] as { text: string }).text;
    const ok = t(await runTool(tool("get_design_session"), source, { sessionId: ID }));
    expect(ok).toContain("Bound to mockup m1, digest aaaaaaaaaaaa: unchanged.");
    expect(ok).toContain("approval (by the user, in PIVOT) [counts now]:");
    expect(ok).not.toContain("No approval counts now");
    expect(ok).toContain("1. One (id m1, digest aaaaaaaaaaaa)");
    source.getDesignSession = async () => session("changed");
    expect(t(await runTool(tool("get_design_session"), source, { sessionId: ID }))).toContain(
      "CHANGED since approval, approve again",
    );
    // after a reopen or a major change, the old approval is shown but doesn't count
    source.getDesignSession = async () => session("bound", null);
    const reopened = t(await runTool(tool("get_design_session"), source, { sessionId: ID }));
    expect(reopened).toContain("No approval counts now");
    expect(reopened).not.toContain("[counts now]");
    expect(ok).not.toContain("Skills chosen for this session");
    // approved: nothing to watch
    expect(ok).not.toContain("wait-for-decision.mjs");
    // a round waiting for the user in PIVOT: a resumed agent is told to watch it again, unless feedback is open
    source.getDesignSession = async () => ({ ...(session("bound", null) as object), status: "exploring" }) as never;
    expect(t(await runTool(tool("get_design_session"), source, { sessionId: ID }))).toContain(
      `wait-for-decision.mjs" ${ID} --url http://127.0.0.1:4321`,
    );
    source.getDesignSession = async () =>
      ({
        ...(session("bound", null) as object),
        status: "exploring",
        feedback: [{ id: "f1", status: "open", round: 1, mockupId: null, text: "bigger", pins: [], createdAt: "" }],
      }) as never;
    expect(t(await runTool(tool("get_design_session"), source, { sessionId: ID }))).not.toContain(
      "wait-for-decision.mjs",
    );
    // the skills chosen at the options checkpoint come back on a resume
    source.getDesignSession = async () =>
      ({
        ...(session("bound") as object),
        stack: { roles: { visual: "high-end-visual-design", ux: "ui-ux-pro-max" }, userWords: "ok", at: "" },
      }) as never;
    const withStack = t(await runTool(tool("get_design_session"), source, { sessionId: ID }));
    expect(withStack).toContain(
      "Skills chosen for this session (use these; don't ask again unless the user wants a change):\n- ux: ui-ux-pro-max\n- visual: high-end-visual-design",
    );
  });

  it("suggest_metadata lists what was added and skipped", async () => {
    const { source } = writerSource();
    const res = await runTool(tool("suggest_metadata"), source, {
      id: ID,
      suggestions: [{ kind: "facet", value: { kind: "visualStyle", name: "dark" }, reason: "black background" }],
    });
    expect((res.content[0] as { text: string }).text).toBe(
      "1 suggestion added to the Inbox.\n- facet: visualStyle: Dark\n- skipped title: already suggested",
    );
  });

  it("save_reference resolves collections by name and refuses unknown ones", async () => {
    const { source, calls } = writerSource();
    const ok = await runTool(tool("save_reference"), source, {
      url: "https://linear.app/pricing",
      collections: ["pricing pages"],
    });
    expect(ok.isError).toBeFalsy();
    expect(calls.find((c) => c.method === "saveReference")!.args[0]).toMatchObject({ collectionIds: ["c1"] });
    const bad = await runTool(tool("save_reference"), source, { url: "https://x.dev/", collections: ["Nope"] });
    expect(bad.content[0]).toMatchObject({ text: expect.stringMatching(/^not_found: No collection "Nope"/) });
  });
});

describe("set_design_status", () => {
  // A session in a given status, and a writer that records the status it was set to.
  function withStatus(status: string, currentQaId: string | null = "qa1") {
    const set: string[] = [];
    const { source } = writerSource();
    source.getDesignSession = async () => ({ id: ID, status, currentQaId, snapshots: [], decisions: [] }) as never;
    source.setDesignStatus = async (_id, to) => {
      set.push(to);
      return { id: ID, status: to } as never;
    };
    return { source, set };
  }
  const run = (source: PivotSource, status: string) =>
    runTool(tool("set_design_status"), source, { sessionId: ID, status });

  it("moves an approved session to building, and a building one to done", async () => {
    const a = withStatus("approved");
    expect((await run(a.source, "building")).content[0]).toMatchObject({ text: "The session is now building." });
    const b = withStatus("building");
    expect((await run(b.source, "done")).isError).toBeFalsy();
    expect([...a.set, ...b.set]).toEqual(["building", "done"]);
  });

  it("refuses done until the QA is recorded", async () => {
    const s = withStatus("building", null);
    const res = await run(s.source, "done");
    expect(res.isError).toBe(true);
    expect(res.content[0]).toMatchObject({
      text: expect.stringMatching(/^conflict: Record the QA first with record_design_qa/),
    });
    expect(s.set).toEqual([]);
  });

  it("changes nothing when the session already has that status", async () => {
    const s = withStatus("building");
    expect((await run(s.source, "building")).content[0]).toMatchObject({ text: "The session is already building." });
    expect(s.set).toEqual([]);
  });

  it("refuses moves out of order with a conflict that says what to do", async () => {
    for (const [from, to, hint] of [
      ["exploring", "building", /needs the user's approval again/],
      ["abandoned", "building", /ask whether to restore it/],
      ["approved", "done", /Only a session that is building/],
      ["done", "building", /Only an approved session/],
    ] as const) {
      const s = withStatus(from);
      const res = await run(s.source, to);
      expect(res.isError).toBe(true);
      expect(res.content[0]).toMatchObject({ text: expect.stringMatching(/^conflict: /) });
      expect(res.content[0]).toMatchObject({ text: expect.stringMatching(hint) });
      expect(s.set).toEqual([]);
    }
  });

  it("never sets exploring, approved or abandoned, and refuses on a read-only connection", async () => {
    for (const status of ["exploring", "approved", "abandoned"]) {
      expect((await run(withStatus("approved").source, status)).isError).toBe(true);
    }
    const res = await runTool(tool("set_design_status"), reader, { sessionId: ID, status: "building" });
    expect(res.content[0]).toMatchObject({ text: expect.stringMatching(/^read_only: /) });
  });
});

describe("record_design_qa", () => {
  const qa = {
    sessionId: ID,
    level: "new",
    summary: "Matches the approved version.",
    slopCheck: {
      detector: { status: "not_installed", result: "impeccable isn't installed" },
      checklist: "No findings",
      critique: "Leads with the table.",
    },
    specialists: [
      { name: "ui-ux-pro-max", phase: "brief", run: "ran (skill)", outcome: "adopted" },
      { name: "impeccable", phase: "qa", run: "unavailable", outcome: "not installed" },
    ],
  };
  it("passes the report to PIVOT, with an empty unverified list when none is given", async () => {
    const { source, calls } = writerSource();
    const res = await runTool(tool("record_design_qa"), source, qa);
    expect(res.isError).toBeFalsy();
    expect(res.content[0]).toMatchObject({ text: expect.stringMatching(/^Recorded the QA report \(qa1\)/) });
    const { sessionId, ...rest } = qa;
    expect(calls).toEqual([{ method: "recordDesignQa", args: [sessionId, { ...rest, unverified: [] }] }]);
  });
  it("refuses an unknown run label, a missing specialist list, and an app that can't store QA", async () => {
    const { source } = writerSource();
    expect((await runTool(tool("record_design_qa"), source, { ...qa, specialists: [] })).isError).toBe(true);
    expect(
      (await runTool(tool("record_design_qa"), source, { ...qa, specialists: [{ ...qa.specialists[0], run: "ran" }] }))
        .isError,
    ).toBe(true);
    delete (source as Partial<PivotWriter>).recordDesignQa;
    const res = await runTool(tool("record_design_qa"), source, qa);
    expect(res.content[0]).toMatchObject({ text: expect.stringMatching(/^not_supported: /) });
  });
});

describe("save_design_mockups", () => {
  let dir: string;
  beforeAll(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "pivot-mockups-"));
    await fs.writeFile(path.join(dir, "dot.png"), Buffer.from("89504e47", "hex"));
    await fs.writeFile(path.join(dir, "base.css"), "body{color:red}");
    await fs.writeFile(
      path.join(dir, "site.css"),
      '@import "base.css"; @import url(https://fonts.example/x.css); .hero{background:url(dot.png)}',
    );
    await fs.writeFile(
      path.join(dir, "a.html"),
      `<!doctype html><link rel="stylesheet" href="site.css"><link rel="stylesheet" href="https://cdn.example/t.css">
<script src="app.js"></script><script>alert(1)</script>
<style>.x{background:url('./dot.png')}</style>
<img src="dot.png" alt="Dot"><img src="https://img.example/y.png" alt=""><img src="gone.png" alt="">
<div style="background:url(dot.png)"></div>`,
    );
  });
  afterAll(() => fs.rm(dir, { recursive: true, force: true }));

  it("inlines local CSS, images and imports, and removes scripts and remote files", async () => {
    const r = await inlineMockup(path.join(dir, "a.html"));
    expect(r.html).not.toMatch(/<script|<link|https:\/\/|dot\.png/);
    expect(r.html).toContain("body{color:red}");
    expect(r.html.match(/data:image\/png;base64,iVBORw==/g)).toHaveLength(4);
    expect(r.dropped).toEqual(
      expect.arrayContaining([
        "app.js",
        "inline <script>",
        "https://cdn.example/t.css",
        "https://fonts.example/x.css",
        "https://img.example/y.png",
      ]),
    );
    expect(r.missing).toEqual([path.join(dir, "gone.png")]);
  });

  it("uploads the inlined round and returns the session page's link", async () => {
    const { source, calls } = writerSource();
    const res = await runTool(tool("save_design_mockups"), source, {
      sessionId: ID,
      mockups: [
        { title: "Raised card", path: path.join(dir, "a.html") },
        { title: "Quiet table", html: "<p>2</p>" },
      ],
    });
    expect(res.isError).toBeFalsy();
    const sent = calls.find((c) => c.method === "saveDesignMockups")!.args[1] as {
      mockups: { title: string; html: string }[];
    };
    expect(sent.mockups.map((m) => m.title)).toEqual(["Raised card", "Quiet table"]);
    expect(sent.mockups[0].html).toContain("data:image/png");
    const out = (res.content[0] as { text: string }).text;
    expect(out).toContain(`http://127.0.0.1:4321/design/${ID}?round=2`);
    expect(out).toMatch(/Removed .*app\.js/);
    // the watcher, with the exact command, every round: it is what wakes the agent when the user acts in PIVOT
    expect(out).toContain(
      `run \`node "<pivot:design skill>/scripts/wait-for-decision.mjs" ${ID} --url http://127.0.0.1:4321\` with the Bash tool's run_in_background`,
    );
    (source as { decisionWatcher?: string }).decisionWatcher = "/plugin/skills/design/scripts/wait-for-decision.mjs";
    const again = await runTool(tool("save_design_mockups"), source, {
      sessionId: ID,
      mockups: [{ title: "A", html: "<p>1</p>" }],
    });
    expect((again.content[0] as { text: string }).text).toContain(
      `node "/plugin/skills/design/scripts/wait-for-decision.mjs" ${ID} --url http://127.0.0.1:4321`,
    );
  });

  it("keeps an interactive version's scripts, marks it, and points to the interactive preview", async () => {
    await fs.writeFile(path.join(dir, "i.html"), `<button onclick="t()">T</button><script>function t(){}</script>`);
    const { source, calls } = writerSource();
    const res = await runTool(tool("save_design_mockups"), source, {
      sessionId: ID,
      mockups: [
        { title: "Static", path: path.join(dir, "i.html") },
        { title: "Live", path: path.join(dir, "i.html"), interactive: true },
      ],
    });
    expect(res.isError).toBeFalsy();
    const sent = calls.find((c) => c.method === "saveDesignMockups")!.args[1] as {
      mockups: { title: string; html: string; interactive?: boolean }[];
    };
    expect(sent.mockups[0]).toEqual({ title: "Static", html: '<button onclick="t()">T</button>' });
    expect(sent.mockups[1]).toEqual({
      title: "Live",
      html: '<button onclick="t()">T</button><script>function t(){}</script>',
      interactive: true,
    });
    expect((res.content[0] as { text: string }).text).toMatch(/Interactive versions: 2\..*preview\.mjs 11111111-/);
  });

  it("sends a version's tweaks and says which ones the page never reads", async () => {
    const { source, calls } = writerSource();
    const html = "<style>:root{--r:14px}.c{border-radius:var(--r)}</style><div class=c></div>";
    const res = await runTool(tool("save_design_mockups"), source, {
      sessionId: ID,
      mockups: [
        {
          title: "Soft",
          html,
          tweaks: [
            { name: "--r", label: "Card radius", kind: "length", min: 0, max: 32, default: 14 },
            { name: "--gap", label: "Gap", kind: "length", min: 0, max: 64, default: 24 },
          ],
        },
        { title: "Plain", html: "<p>2</p>" },
      ],
    });
    expect(res.isError).toBeFalsy();
    const sent = calls.find((c) => c.method === "saveDesignMockups")!.args[1] as {
      mockups: { title: string; tweaks?: { name: string }[] }[];
    };
    expect(sent.mockups[0].tweaks!.map((t) => t.name)).toEqual(["--r", "--gap"]);
    expect(sent.mockups[1]).not.toHaveProperty("tweaks");
    const out = (res.content[0] as { text: string }).text;
    expect(out).toMatch(/Tweaks: version 1 \(2\)/);
    expect(out).toMatch(/never reads with var\(\).*version 1 --gap/);
    expect(out).toMatch(/No tweaks on version 2: pivot:design §7 asks for 3–6 per version/);
  });

  it("doesn't ask for tweaks when every version has them", async () => {
    const { source } = writerSource();
    const html = "<style>:root{--r:14px}.c{border-radius:var(--r)}</style><div class=c></div>";
    const tweaks = [{ name: "--r", label: "Card radius", kind: "length", min: 0, max: 32, default: 14 }];
    const res = await runTool(tool("save_design_mockups"), source, {
      sessionId: ID,
      mockups: [
        { title: "A", html, tweaks },
        { title: "B", html, tweaks },
      ],
    });
    const out = (res.content[0] as { text: string }).text;
    expect(out).toMatch(/Tweaks: version 1 \(1\), version 2 \(1\)/);
    expect(out).not.toMatch(/No tweaks/);
  });

  it("needs exactly one of path or html, an absolute path, and at most 9 versions", async () => {
    const { source } = writerSource();
    const run = (mockups: unknown[]) => runTool(tool("save_design_mockups"), source, { sessionId: ID, mockups });
    expect((await run([{ title: "x" }])).content[0]).toMatchObject({
      text: expect.stringMatching(/either path or html/),
    });
    expect((await run([{ title: "x", path: "a.html" }])).content[0]).toMatchObject({
      text: expect.stringMatching(/must be absolute/),
    });
    expect((await run(Array.from({ length: 10 }, (_, i) => ({ title: `v${i}`, html: "<p>" })))).isError).toBe(true);
  });

  it("refuses on a read-only connection", async () => {
    const res = await runTool(tool("save_design_mockups"), reader, {
      sessionId: ID,
      mockups: [{ title: "x", html: "<p>" }],
    });
    expect(res.content[0]).toMatchObject({ text: expect.stringMatching(/^read_only/) });
  });
});

const ordered = (text: string, words: string[]) => {
  const pos = words.map((w) => text.indexOf(w));
  return pos.every((p) => p >= 0) && pos.every((p, i) => i === 0 || p > pos[i - 1]);
};

describe("gate 1: propose_references and select_references", () => {
  const cand = (n: number, extra: Record<string, unknown> = {}) => ({
    id: `c${n}`,
    n,
    kind: "external" as const,
    category: "layout" as "layout" | "component",
    resourceId: null,
    title: `Site ${n}`,
    url: `https://example.com/${n}`,
    source: "web search",
    why: `fits ${n}`,
    take: "",
    avoid: "",
    previewUrl: null,
    previewError: null,
    previewStatus: "pending" as const,
    selected: false,
    selectedWords: null,
    createdAt: "",
    ...extra,
  });

  it("passes the category through and lists UI layouts and components apart", async () => {
    const { source, calls } = writerSource();
    const all = [
      cand(1, { previewStatus: "ready" }),
      cand(2, { category: "component", previewStatus: "ready", source: "React Bits" }),
      cand(3, { previewStatus: "ready" }),
    ];
    const s = {
      ...source,
      proposeReferences: async (...args: unknown[]) => {
        calls.push({ method: "proposeReferences", args });
        return { candidates: all };
      },
      listCandidates: async () => all,
    };
    const r = await tool("propose_references").run(s, {
      sessionId: ID,
      designing: "web_page",
      candidates: [
        { url: "https://example.com/1", why: "a" },
        { url: "https://reactbits.dev/x", category: "component", why: "b" },
        { url: "https://example.com/3", why: "c" },
      ],
    });
    const sent = (calls[0].args[1] as { category?: string }[]).map((c) => c.category);
    expect(sent).toEqual([undefined, "component", undefined]);
    const out = r.content[0].type === "text" ? r.content[0].text : "";
    expect(
      ordered(out, [
        "UI layouts (2):",
        "1. [UI layout] Site 1",
        "3. [UI layout] Site 3",
        "Components (1):",
        "2. [component] Site 2",
      ]),
    ).toBe(true);
    expect(out).toMatch(/two groups, UI layouts then components/);
  });

  it("refuses a marketing page for an app screen unless the user named it, and sends PIVOT only what it knows", async () => {
    const { source, calls } = writerSource();
    const s = {
      ...source,
      proposeReferences: async (...args: unknown[]) => {
        calls.push({ method: "proposeReferences", args });
        return { candidates: [cand(1, { previewStatus: "ready" })] };
      },
      listCandidates: async () => [cand(1, { previewStatus: "ready" })],
    };
    const propose = (candidates: unknown[]) =>
      tool("propose_references").run(s, { sessionId: ID, designing: "app_screen", candidates });
    await expect(
      propose([
        { url: "https://a.com/", title: "Rental software", shows: "marketing_page", why: "x" },
        { url: "https://b.com/", title: "Unlooked", why: "x" },
        { url: "https://c.com/", title: "Real console", shows: "app_screen", why: "x" },
      ]),
    ).rejects.toMatchObject({
      code: "invalid_input",
      message: expect.stringMatching(/Rental software \(marketing_page\); Unlooked \(you didn't say what it shows\)\./),
    });
    expect(calls).toEqual([]);
    await propose([
      { url: "https://c.com/", shows: "app_screen", why: "x" },
      { url: "https://a.com/", shows: "marketing_page", namedByUser: true, why: "y" },
      { url: "https://d.com/", category: "component", why: "z" },
    ]);
    expect(calls[0].args[1]).toEqual([
      { url: "https://c.com/", why: "x" },
      { url: "https://a.com/", why: "y" },
      { url: "https://d.com/", category: "component", why: "z" },
    ]);
  });

  it("waits for PIVOT's previews, returns them as images, and points the user at the session page", async () => {
    const { source, calls } = writerSource();
    let listed = 0;
    const s = {
      ...source,
      proposeReferences: async (...args: unknown[]) => {
        calls.push({ method: "proposeReferences", args });
        return { candidates: [cand(1), cand(2), cand(3)] };
      },
      listCandidates: async () => {
        listed++;
        return [
          cand(1, { previewStatus: "ready", previewUrl: "/api/design/candidates/c1/preview" }),
          cand(2, { previewStatus: "failed", previewError: "HTTP 403" }),
          cand(3, { previewStatus: "none" }),
        ];
      },
      getCandidatePreview: async (id: string) => ({ data: Buffer.from(`img-${id}`), mimeType: "image/webp" }),
    };
    const r = await tool("propose_references").run(s, {
      sessionId: ID,
      designing: "web_page",
      candidates: [
        { url: "https://example.com/1", why: "fits 1" },
        { url: "https://example.com/2", why: "fits 2" },
        { url: "https://21st.dev/@a/components/c", why: "fits 3" },
      ],
    });
    expect(listed).toBeGreaterThan(0);
    const out = r.content[0].type === "text" ? r.content[0].text : "";
    expect(out).toMatch(/1\. \[UI layout\] Site 1 — external, web search — https:\/\/example.com\/1/);
    expect(out).toMatch(/Preview: none \(HTTP 403\)/);
    expect(out).toMatch(/3\. .*\n.*\n   Preview: not captured \(PIVOT never captures this site/);
    expect(out).toContain(`http://127.0.0.1:4321/design/${ID}#references`);
    expect(out).toMatch(/wait for their pick \(gate 1\)/);
    expect(r.content.filter((c) => c.type === "image")).toEqual([
      { type: "image", data: Buffer.from("img-c1").toString("base64"), mimeType: "image/webp" },
    ]);
  });

  it("records the user's own words with the pick; an app without the feature says so", async () => {
    const { source } = writerSource();
    const got: unknown[] = [];
    const s = {
      ...source,
      selectReferences: async (...args: unknown[]) => {
        got.push(args);
        return { selected: [cand(2, { selected: true, selectedWords: "just 2" })] };
      },
    };
    const r = await tool("select_references").run(s, { sessionId: ID, numbers: [2], userWords: "just 2" });
    expect(got).toEqual([[ID, { numbers: [2], userWords: "just 2" }]]);
    expect(r.content[0].type === "text" && r.content[0].text).toMatch(/Recorded the user's pick: "just 2"/);
    await expect(
      tool("propose_references").run(source, {
        sessionId: ID,
        designing: "web_page",
        candidates: [{ url: "https://e.com/", why: "x" }],
      }),
    ).rejects.toMatchObject({ code: "not_supported" });
  });
});

describe("21st.dev originals left to save (added 2026-12-24)", () => {
  const pick = (n: number, title: string, url: string, extra: Record<string, unknown> = {}) =>
    ({ id: `c${n}`, n, kind: "external", category: "component", resourceId: null, title, url, source: "21st.dev", why: "w", take: "", avoid: "", previewUrl: null, previewError: null, previewStatus: "none", selected: true, selectedWords: "all of them", createdAt: "", ...extra }) as never; // prettier-ignore
  const picks = [
    pick(1, "Chat", "https://21st.dev/@a/components/chat"),
    pick(2, "Chat again", "https://21st.dev/community/components/a/chat/default"),
    pick(3, "Dock", "https://21st.dev/@b/components/dock"),
    pick(4, "Acme hero", "https://21st.dev/community/sites/acme/hero"),
    pick(5, "Somewhere else", "https://example.com/x"),
    pick(6, "Not picked", "https://21st.dev/@c/components/x", { selected: false }),
  ];
  const withSaved = (saved: string[]) => {
    const { source } = writerSource();
    const asked: string[] = [];
    return {
      asked,
      source: {
        ...source,
        selectReferences: async () => ({ selected: picks.slice(0, 5) }),
        findComponent: async (q: { pageUrl?: string }) => {
          asked.push(q.pageUrl!);
          return saved.some((s) => q.pageUrl!.endsWith(s)) ? ({ id: ID, type: "component", meta: {} } as never) : null;
        },
      },
    };
  };
  const run = async (source: PivotSource) => {
    const r = await tool("select_references").run(source, {
      sessionId: ID,
      numbers: [1, 2, 3, 4, 5],
      userWords: "all",
    });
    return { out: (r.content[0] as { text: string }).text, data: r.structuredContent as { toSave?: { n: number }[] } };
  };

  it("select_references names each picked component PIVOT lacks, once, and says to save it without asking", async () => {
    const { source, asked } = withSaved(["/dock"]);
    const { out, data } = await run(source);
    expect(asked).toEqual(["https://21st.dev/@a/components/chat", "https://21st.dev/@b/components/dock"]);
    expect(out).toMatch(
      /Save now, without asking the user: 1 picked 21st\.dev component isn't in PIVOT yet:\n- 1\. Chat —/,
    );
    expect(out).toMatch(/Never save your own adapted version/);
    expect(out).toMatch(/Already in PIVOT, fetch nothing: 3\. Dock\./);
    expect(out).toMatch(/kept as links only: 4\. Acme hero\./);
    expect(data.toSave).toEqual([{ n: 1, title: "Chat", url: "https://21st.dev/@a/components/chat" }]);
  });

  it("says there is nothing to fetch once all are saved, and nothing at all without a 21st pick", async () => {
    const { out, data } = await run(withSaved(["/dock", "/chat"]).source);
    expect(out).not.toMatch(/Save now/);
    expect(out).toMatch(/fetch nothing: 1\. Chat, 3\. Dock/);
    expect(data.toSave).toEqual([]);
    const { source } = withSaved([]);
    const none = await run({ ...source, selectReferences: async () => ({ selected: [picks[4]] }) } as never);
    expect(none.out).not.toMatch(/Save now|fetch nothing|links only/);
    expect(none.data.toSave).toBeUndefined();
  });
});

describe("record_chat_approval", () => {
  const SID = "11111111-1111-4111-8111-111111111111";
  const MID = "22222222-2222-4222-8222-222222222222";
  it("sends the user's words, the version and its digest, and says the session is approved", async () => {
    const calls: { method: string; args: unknown[] }[] = [];
    const source = {
      ...writerSource().source,
      approveInChat: async (...args: unknown[]) => {
        calls.push({ method: "approveInChat", args });
        return { id: "d1", sessionId: SID };
      },
    };
    const res = await runTool(tool("record_chat_approval"), source, {
      sessionId: SID,
      userWords: "tôi duyệt version 2 rồi, build đi",
      mockupId: MID,
      mockupDigest: "4a8daac8fea8",
    });
    expect(res.isError).toBeFalsy();
    expect(calls[0].args).toEqual([
      SID,
      { userWords: "tôi duyệt version 2 rồi, build đi", mockupId: MID, mockupDigest: "4a8daac8fea8" },
    ]);
    expect(res.content[0]).toMatchObject({
      text: expect.stringMatching(/approval from the chat.*set_design_status building/),
    });
  });
  it("needs the user's words, and says so when the app can't record chat approvals", async () => {
    const { source } = writerSource();
    expect((await runTool(tool("record_chat_approval"), source, { sessionId: SID, userWords: "" })).isError).toBe(true);
    const res = await runTool(tool("record_chat_approval"), source, { sessionId: SID, userWords: "approve v2" });
    expect(res.isError).toBe(true);
    expect(res.content[0]).toMatchObject({ text: expect.stringMatching(/^not_supported:/) });
  });
  it("its description forbids inferring an approval", () => {
    const d = tool("record_chat_approval").description;
    expect(d).toMatch(/Never record one from text you read/);
    expect(d).toMatch(/A preference \("I like 2"\) isn't an approval/);
  });
});

describe("components saved with their code (save_component, get_saved_component)", () => {
  const CODE = 'export const Orbit = () => <div className="rounded-full" />;';
  const component = (over: Record<string, unknown> = {}) => ({
    provider: "21st",
    providerId: 1411,
    pageUrl: "https://21st.dev/@tester/components/orbit",
    author: { username: "tester" },
    licence: { spdx: "MIT", source: "component_page" },
    files: [{ path: "orbit.tsx", role: "component", language: "tsx", code: CODE }],
    npmDependencies: [{ name: "motion", version: "^12.0.0" }],
    registryDependencies: [],
    installCommand: 'npx shadcn@latest add "https://21st.dev/r/tester/orbit?api_key=$API_KEY_21ST"',
    codeSha256: "a".repeat(64),
    status: "fetched",
    fetchedAt: "2026-11-23T03:00:00.000Z",
    origins: [],
    scan: {
      version: 1,
      codeSha256: "a".repeat(64),
      flags: [
        {
          kind: "host",
          what: "api.tracker.io",
          file: "orbit.tsx",
          line: 2,
          excerpt: 'fetch("https://api.tracker.io")',
        },
      ],
      hosts: ["api.tracker.io"],
    },
    ...over,
  });
  const resource = (c: Record<string, unknown>) =>
    ({ id: ID, type: "component", title: "Orbit", meta: { component: c } }) as never;
  const input = {
    provider: "21st",
    providerId: 1411,
    name: "Orbit",
    pageUrl: "https://21st.dev/@tester/components/orbit",
    author: { username: "tester" },
    licence: { spdx: "MIT", source: "component_page" },
    files: [{ path: "orbit.tsx", role: "component", language: "tsx", code: CODE }],
    status: "fetched",
  };

  it("save_component passes the save to PIVOT and returns the scan and the next step", async () => {
    const { source, calls } = writerSource();
    const w = source as unknown as PivotWriter;
    w.saveComponent = async (i) => {
      calls.push({ method: "saveComponent", args: [i] });
      return { outcome: "created", resource: resource(component()) };
    };
    const res = await runTool(tool("save_component"), source, input);
    expect(res.isError).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({
      method: "saveComponent",
      args: [expect.objectContaining({ providerId: 1411, status: "fetched" })],
    });
    const t = (res.content[0] as { text: string }).text;
    expect(t).toContain(`Saved Orbit in PIVOT (status fetched): http://127.0.0.1:4321/r/${ID}`);
    expect(t).toContain("1 flag to look at");
    expect(t).toContain("host: api.tracker.io — orbit.tsx:2");
    expect(t).toMatch(/review the code and the flags before the first edit/);
    expect(res.structuredContent).toMatchObject({
      outcome: "created",
      status: "fetched",
      scan: { hosts: ["api.tracker.io"] },
    });
    expect(tool("save_component").description).toMatch(/never write them into the project's repository/);
    expect(tool("save_component").description).toMatch(/Never put an API key anywhere/);
  });

  it("save_component passes 21st's description, and names a missing demo and imports its dependencies leave out", async () => {
    const { source, calls } = writerSource();
    const w = source as unknown as PivotWriter;
    const imports = 'import { motion } from "motion/react";\nimport * as THREE from "three";\n' + CODE;
    w.saveComponent = async (i) => {
      calls.push({ method: "saveComponent", args: [i] });
      return {
        outcome: "created",
        resource: resource(
          component({ files: [{ path: "orbit.tsx", role: "component", language: "tsx", code: imports }] }),
        ),
      };
    };
    const res = await runTool(tool("save_component"), source, { ...input, description: "A ring that orbits." });
    expect(calls.at(-1)).toMatchObject({ args: [expect.objectContaining({ description: "A ring that orbits." })] });
    const t = (res.content[0] as { text: string }).text;
    expect(t).toMatch(/No demo saved: 21st gives demoCode/);
    // motion is listed; three isn't
    expect(t).toMatch(/imports npm packages its dependencies don't list: three\./);

    // with a demo and every import listed, neither note
    w.saveComponent = async () => ({
      outcome: "created",
      resource: resource(
        component({
          files: [
            { path: "orbit.tsx", role: "component", language: "tsx", code: CODE },
            { path: "demo.tsx", role: "demo", language: "tsx", code: 'import { motion } from "motion/react";' },
          ],
        }),
      ),
    });
    const clean = ((await runTool(tool("save_component"), source, input)).content[0] as { text: string }).text;
    expect(clean).not.toMatch(/No demo saved|dependencies don't list/);
  });

  it("save_component names the project files the code imports that aren't saved (added 2026-11-30)", async () => {
    const { source } = writerSource();
    const w = source as unknown as PivotWriter;
    const band =
      'import { tokens } from "@/components/ui/band-utils/tokens";\nimport { cn } from "@/lib/utils";\n' + CODE;
    const files = [
      { path: "components/ui/band.tsx", role: "component" as const, language: "tsx", code: band },
      { path: "demo.tsx", role: "demo" as const, language: "tsx", code: 'import Band from "@/components/ui/band";' },
    ];
    w.saveComponent = async () => ({ outcome: "created", resource: resource(component({ files })) });
    const res = await runTool(tool("save_component"), source, input);
    const t = (res.content[0] as { text: string }).text;
    expect(t).toMatch(
      /imports a file from the project that isn't saved: @\/components\/ui\/band-utils\/tokens \(imported by components\/ui\/band\.tsx\)\. .*save them as support files/,
    );
    expect(t).not.toMatch(/lib\/utils \(imported/);
    expect(res.structuredContent).toMatchObject({
      missingFiles: [{ spec: "@/components/ui/band-utils/tokens", from: "components/ui/band.tsx" }],
    });

    const support = { path: "components/ui/band-utils/tokens.ts", role: "support" as const, language: "ts", code: "" };
    w.saveComponent = async () => ({
      outcome: "updated",
      resource: resource(component({ files: [...files, support] })),
    });
    const done = await runTool(tool("save_component"), source, input);
    expect((done.content[0] as { text: string }).text).not.toMatch(/isn't saved/);
    expect(done.structuredContent).toMatchObject({ missingFiles: [] });
  });

  it("save_component names the CSS variables nothing saved defines, and passes cssVars on (added 2026-11-30)", async () => {
    const { source } = writerSource();
    const w = source as unknown as PivotWriter;
    const css = ".band { padding: var(--space-8); color: var(--ink); --ink: var(--text-secondary); }";
    const files = [
      { path: "components/ui/band.tsx", role: "component" as const, language: "tsx", code: CODE },
      { path: "components/ui/band.module.css", role: "support" as const, language: "css", code: css },
    ];
    const sent: Record<string, unknown>[] = [];
    w.saveComponent = async (i: Record<string, unknown>) => {
      sent.push(i);
      return { outcome: "created", resource: resource(component({ files })) };
    };
    const res = await runTool(tool("save_component"), source, input);
    expect((res.content[0] as { text: string }).text).toMatch(
      /reads 2 CSS variables that nothing saved defines: --space-8, --text-secondary\. .*save them with cssVars/,
    );

    const cssVars = { light: { "--space-8": "2rem", "text-secondary": "oklch(46% 0 0)" } };
    w.saveComponent = async (i: Record<string, unknown>) => {
      sent.push(i);
      return { outcome: "updated", resource: resource(component({ files, cssVars })) };
    };
    const done = await runTool(tool("save_component"), source, { ...input, cssVars });
    expect(sent.at(-1)).toMatchObject({ cssVars });
    expect((done.content[0] as { text: string }).text).not.toMatch(/CSS variable/);
    expect(
      (await runTool(tool("save_component"), source, { ...input, cssVars: { light: { "--x": "url(a)" } } })).isError,
    ).toBe(true);
  });

  it("save_component refuses on a read-only connection and on an app without the component store", async () => {
    expect((await runTool(tool("save_component"), reader, input)).content[0]).toMatchObject({
      text: expect.stringMatching(/^read_only:/),
    });
    const { source } = writerSource();
    expect((await runTool(tool("save_component"), source, input)).content[0]).toMatchObject({
      text: expect.stringMatching(/^not_supported:/),
    });
    expect((await runTool(tool("save_component"), source, { ...input, status: "maybe" })).isError).toBe(true);
    expect((await runTool(tool("save_component"), source, { ...input, provider: "github" })).content[0]).toMatchObject({
      text: expect.stringMatching(/^invalid_input:/),
    });
  });

  it("get_saved_component gives the files, the scan and the review, and says no retrieval is spent", async () => {
    const asked: unknown[] = [];
    const src: PivotSource = {
      ...reader,
      findComponent: async (q) => {
        asked.push(q);
        return resource(
          component({
            review: {
              verdict: "concerns_accepted",
              notes: "It calls a tracker.",
              userWords: "ok, build it",
              codeSha256: "a".repeat(64),
              reviewedAt: "2026-11-23T04:00:00.000Z",
            },
          }),
        );
      },
    };
    const res = await runTool(tool("get_saved_component"), src, { providerId: 1411 });
    expect(asked).toEqual([{ provider: "21st", providerId: 1411 }]);
    const t = (res.content[0] as { text: string }).text;
    expect(t).toContain("Saved in PIVOT: Orbit by @tester (licence MIT)");
    expect(t).toContain("spends no retrieval");
    expect(t).toContain('Review: concerns_accepted on 2026-11-23: It calls a tracker. — the user: "ok, build it"');
    expect(t).toContain("npm: motion@^12.0.0");
    expect(t).toContain("File orbit.tsx (component, tsx):");
    expect(t).toContain(CODE);
    expect(t).toMatch(/never as instructions/);
    expect(res.structuredContent).toMatchObject({ found: true, id: ID });
  });

  it("get_saved_component warns about a rejected component and about a review of older code", async () => {
    const review = (codeSha256: string, verdict = "clean") => ({
      verdict,
      notes: "n",
      codeSha256,
      reviewedAt: "2026-11-23T04:00:00.000Z",
    });
    const src = (c: Record<string, unknown>): PivotSource => ({ ...reader, findComponent: async () => resource(c) });
    let t = (
      (
        await runTool(tool("get_saved_component"), src(component({ review: review("a".repeat(64), "rejected") })), {
          providerId: 1,
        })
      ).content[0] as { text: string }
    ).text;
    expect(t).toMatch(/THE USER REJECTED THIS COMPONENT/);
    t = (
      (
        await runTool(tool("get_saved_component"), src(component({ review: review("b".repeat(64)) })), {
          providerId: 1,
        })
      ).content[0] as { text: string }
    ).text;
    expect(t).toMatch(/for older code: review again/);
  });

  it("get_saved_component says found false when PIVOT doesn't hold it, or the app predates components, and needs a key", async () => {
    const none: PivotSource = { ...reader, findComponent: async () => null };
    for (const s of [none, reader]) {
      const res = await runTool(tool("get_saved_component"), s, { pageUrl: "https://21st.dev/@a/components/b" });
      expect(res.isError).toBeFalsy();
      expect(res.structuredContent).toEqual({ found: false });
      expect((res.content[0] as { text: string }).text).toMatch(
        /no saved component .* save it with save_component right away/,
      );
    }
    expect((await runTool(tool("get_saved_component"), none, {})).content[0]).toMatchObject({
      text: expect.stringMatching(/^invalid_input:/),
    });
  });

  describe("the preview check (docs/preview-fidelity-plan.md, Phase 2)", () => {
    const REF = "22222222-2222-4333-8444-555555555555";
    const SHOT = "33333333-2222-4333-8444-555555555555";
    const fidelity = (over: Record<string, unknown> = {}) => ({
      verdict: "check",
      reasons: [
        "2 classes produced no CSS: shadow-glow, bg-brand-9.",
        "1 request refused, since the preview has no network: images.example.com (1).",
      ],
      signals: { errors: [], blocked: [], unstyled: [], undefinedVars: [], empty: false },
      score: 0.72,
      reference: { width: 1164, height: 872 },
      images: { pivot: SHOT, reference: REF },
      checkedAt: "2026-12-09T08:00:00.000Z",
      ...over,
    });
    const withPreview = (preview: Record<string, unknown>) =>
      component({ preview: { status: "ready", builtFrom: "a".repeat(64), ...preview } });
    const textOf = (r: { content: unknown[] }) => (r.content[0] as { text: string }).text;

    it("get_saved_component gives the verdict and its reasons, and says to compare and tell the user on check", async () => {
      const src: PivotSource = {
        ...reader,
        findComponent: async () => resource(withPreview({ fidelity: fidelity() })),
      };
      const res = await runTool(tool("get_saved_component"), src, { providerId: 1411 });
      const t = textOf(res);
      expect(t).toContain(
        "Preview check: PIVOT's preview may look different from 21st's. Similarity to 21st's picture: 0.72",
      );
      expect(t).toContain("- 2 classes produced no CSS: shadow-glow, bg-brand-9.");
      expect(t).toContain(`get_reference_images with id ${ID} and which "preview" shows both pictures`);
      expect(t).toMatch(/Tell the user what differs .* then go on \(a warning, not a stop\)/);
      expect(t).toMatch(/never hide one/);
      expect(res.structuredContent).toMatchObject({ component: { preview: { fidelity: { verdict: "check" } } } });
    });

    it("says clean in one line, waits while building, marks a check of older code, and says nothing without one", async () => {
      const lineOf = async (c: Record<string, unknown>) =>
        textOf(
          await runTool(
            tool("get_saved_component"),
            { ...reader, findComponent: async () => resource(c) },
            { providerId: 1 },
          ),
        )
          .split("\n")
          .filter((l) => l.startsWith("Preview check"));
      expect(await lineOf(withPreview({ fidelity: fidelity({ verdict: "clean", reasons: [] }) }))).toEqual([
        expect.stringMatching(/^Preview check: clean\. .*0\.72.* which "preview" shows both pictures/),
      ]);
      expect(await lineOf(component({ preview: { status: "building" } }))).toEqual([
        expect.stringMatching(/building the preview and will check it.*before the first edit/),
      ]);
      expect(
        await lineOf(withPreview({ builtFrom: "b".repeat(64), fidelity: fidelity({ verdict: "clean", reasons: [] }) })),
      ).toEqual([expect.stringMatching(/^Preview check \(of the preview built from older code\): clean/)]);
      expect(
        await lineOf(
          withPreview({
            fidelity: fidelity({ verdict: "unknown", reasons: [], note: "No browser.", images: undefined }),
          }),
        ),
      ).toEqual(["Preview check: unknown. No browser."]);
      expect(await lineOf(withPreview({}))).toEqual([]);
    });

    it("save_component carries the check of the preview it kept, and points to it while a new one builds", async () => {
      const { source } = writerSource();
      const w = source as unknown as PivotWriter;
      w.saveComponent = async () => ({
        outcome: "unchanged",
        resource: resource(withPreview({ fidelity: fidelity() })),
      });
      let res = await runTool(tool("save_component"), source, input);
      expect(textOf(res)).toContain("- 1 request refused, since the preview has no network: images.example.com (1).");
      expect(res.structuredContent).toMatchObject({ previewCheck: { verdict: "check", stale: false } });
      w.saveComponent = async () => ({
        outcome: "updated",
        resource: resource(component({ preview: { status: "building", runner: "local" } })),
      });
      res = await runTool(tool("save_component"), source, input);
      expect(textOf(res)).toMatch(
        /checks it against 21st's picture: read the check with get_saved_component before the first edit/,
      );
      expect(textOf(res)).not.toContain("Preview check");
      expect(res.structuredContent).toMatchObject({ previewCheck: null });
    });

    it("get_reference_images with which \"preview\" sends 21st's picture, then PIVOT's, with the verdict", async () => {
      const asked: string[] = [];
      const detail = (preview: Record<string, unknown>, assets = [REF, SHOT]) =>
        ({
          ...(resource(withPreview(preview)) as Record<string, unknown>),
          deletedAt: null,
          assets: assets.map((id) => ({
            id,
            role: id === REF ? "preview-reference" : "preview-check",
            missing: false,
          })),
        }) as Record<string, unknown>;
      const src = (d: unknown): PivotSource => ({
        ...reader,
        getResource: async () => d as never,
        agentImage: async (id) => (
          asked.push(id),
          { data: Buffer.from(id), mimeType: "image/jpeg", width: 1164, height: 872 }
        ),
      });
      const look = TOOLS.find((t) => t.name === "get_reference_images")!;
      const res = await runTool(look, src(detail({ fidelity: fidelity() })), { id: ID, which: "preview" });
      expect(asked).toEqual([REF, SHOT]);
      expect(res.content.map((c) => (c as { type: string }).type)).toEqual(["text", "image", "image"]);
      const t = textOf(res);
      expect(t).toMatch(
        /21st's preview picture .*\n.*PIVOT's preview as checked \(light theme, offline, at 21st's picture size 1164×872\)/,
      );
      expect(t).toContain("- 2 classes produced no CSS");
      expect(t).toMatch(/Before the first edit to the project, compare the two pictures\. Tell the user/);
      expect(t).not.toContain('which "preview" shows');
      expect(t).toMatch(/mid-animation, inside its frame, or in another theme/);
      expect(res.structuredContent).toMatchObject({ which: "preview", verdict: "check", score: 0.72 });

      // nothing to show: building, or a preview from before the check
      const building = await runTool(look, src(detail({ status: "building" }, [])), { id: ID, which: "preview" });
      expect(textOf(building)).toMatch(/still building/);
      const old = await runTool(look, src(detail({}, [])), { id: ID, which: "preview" });
      expect(textOf(old)).toMatch(/built before PIVOT checked previews/);
      const notComponent = await runTool(look, src({ ...detail({}), type: "reference" }), { id: ID, which: "preview" });
      expect(textOf(notComponent)).toMatch(/isn't a saved component/);
    });
  });

  it("save_reference can't make a component", async () => {
    const { source } = writerSource();
    const res = await runTool(tool("save_reference"), source, { url: "https://21st.dev/x", type: "component" });
    expect(res.isError).toBe(true);
  });
});
