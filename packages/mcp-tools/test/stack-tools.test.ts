import { describe, expect, it } from "vitest";
import type { SessionStackDTO } from "@pivot/core/types";
import type { PivotSource, PivotWriter } from "../src/source";
import { sessionStackLines, STACK_TOOLS } from "../src/stack-tools";
import { runTool } from "../src/tools";

const ID = "11111111-2222-4333-8444-555555555555";
const tool = (name: string) => STACK_TOOLS.find((t) => t.name === name)!;

const reader: PivotSource = {
  search: async () => ({ results: [], total: 0, nextCursor: null, sort: "relevance" }),
  getResource: async () => null,
  listTags: async () => [],
  listCollections: async () => [],
  counts: async () => ({}),
  listSources: async () => [],
  agentImage: async () => ({ data: Buffer.alloc(0), mimeType: "image/jpeg", width: 0, height: 0 }),
  agentSlices: async () => ({ slices: [], total: 0, pageWidth: 0, pageHeight: 0 }),
};

const recorded: SessionStackDTO = {
  roles: { ux: "ui-ux-pro-max", motion: "none" },
  extra: [{ skill: "scroll-craft", job: "builds the scroll story" }],
  reason: "A public story page.",
  userWords: "ok",
  at: "2026-12-15T10:00:00.000Z",
};

function source() {
  const calls: { method: string; args: unknown[] }[] = [];
  const w: Partial<PivotWriter> & PivotSource = {
    ...reader,
    saveDesignBrief: async () => ({ sessionId: ID, snapshotId: "x", created: true, duplicate: false }),
    setSessionStack: async (...args: unknown[]) => {
      calls.push({ method: "setSessionStack", args });
      return recorded;
    },
  };
  return { src: w as PivotSource, calls };
}

describe("set_design_stack", () => {
  it("is the only stack tool: no default or project stack, no skill sync or labels", () => {
    expect(STACK_TOOLS.map((t) => t.name)).toEqual(["set_design_stack"]);
  });

  it("records the roles the session runs, extras with their job, the reason and the user's words", async () => {
    const { src, calls } = source();
    const r = await runTool(tool("set_design_stack"), src, {
      sessionId: ID,
      roles: { ux: "ui-ux-pro-max", motion: "none" },
      extra: [{ skill: "scroll-craft", job: "builds the scroll story" }],
      reason: "A public story page.",
      userWords: "ok",
    });
    expect(calls[0].args).toEqual([
      ID,
      {
        roles: { ux: "ui-ux-pro-max", motion: "none" },
        extra: [{ skill: "scroll-craft", job: "builds the scroll story" }],
        reason: "A public story page.",
        userWords: "ok",
      },
    ]);
    const t = r.content[0].type === "text" ? r.content[0].text : "";
    expect(t).toContain("- ux: ui-ux-pro-max");
    expect(t).toContain("- motion: none (skipped)");
    expect(t).toContain("- scroll-craft: builds the scroll story");
    expect(t).toContain('The user\'s answer: "ok"');
  });

  it("refuses odd skill names, and says when the app is too old or the connection read-only", async () => {
    const { src } = source();
    const bad = await runTool(tool("set_design_stack"), src, { sessionId: ID, roles: { ux: "../x" }, userWords: "x" });
    expect(bad.isError).toBe(true);
    const ro = await runTool(tool("set_design_stack"), reader, { sessionId: ID, roles: { ux: "a" }, userWords: "x" });
    expect(ro.content[0].type === "text" && ro.content[0].text).toMatch(/only read/);
    const old = await runTool(
      tool("set_design_stack"),
      { ...reader, saveDesignBrief: async () => ({}) } as unknown as PivotSource,
      { sessionId: ID, roles: { ux: "a" }, userWords: "x" },
    );
    expect(old.content[0].type === "text" && old.content[0].text).toMatch(/update PIVOT/);
  });

  it("prints a recorded stack for get_design_session", () => {
    expect(sessionStackLines({ roles: { qa: "impeccable" }, userWords: "fine", at: "" })).toEqual([
      "- qa: impeccable",
      'The user\'s answer: "fine"',
    ]);
  });
});
