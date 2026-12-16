import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

let tmp: string;
let stack: typeof import("../src/skill-stack");
let design: typeof import("../src/design");
let db: typeof import("../src/db/client");

beforeAll(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "pivot-stack-"));
  Object.assign(process.env, {
    PIVOT_DATA_DIR: path.join(tmp, "data"),
    PIVOT_MIGRATIONS_DIR: path.resolve(__dirname, "../src/db/migrations"),
  });
  delete process.env.DATABASE_URL;
  stack = await import("../src/skill-stack");
  design = await import("../src/design");
  db = await import("../src/db/client");
});

afterAll(async () => {
  await db.closeDb();
  await fs.rm(tmp, { recursive: true, force: true });
});

async function session() {
  const { sessionId } = await design.saveDesignBrief({
    title: "Story page",
    targetProject: "shop",
    milestone: "initial",
    markdown: "## Requirements\n",
  });
  return sessionId;
}

describe("a session's skill stack", () => {
  it("records the skills chosen for a session, with extras, the reason and the user's words", async () => {
    const id = await session();
    const chosen = await stack.setSessionStack(id, {
      roles: { ux: "ui-ux-pro-max", visual: "high-end-visual-design", motion: "none", qa: "" },
      extra: [{ skill: "scroll-craft", job: " builds the scroll-driven story " }],
      reason: "A public story-scrolling page: a visual skill for the look, scroll-craft for the scroll timeline.",
      userWords: "  ok, take your recommendation  ",
    });
    expect(chosen).toMatchObject({
      roles: { ux: "ui-ux-pro-max", visual: "high-end-visual-design", motion: "none" },
      extra: [{ skill: "scroll-craft", job: "builds the scroll-driven story" }],
      userWords: "ok, take your recommendation",
    });
    expect((await design.getDesignSession(id))?.stack).toEqual(chosen);

    // asking again replaces the record
    const again = await stack.setSessionStack(id, { roles: { qa: "impeccable" }, userWords: "just qa" });
    expect(again.extra).toBeUndefined();
    expect((await design.getDesignSession(id))?.stack?.roles).toEqual({ qa: "impeccable" });
  });

  it("refuses unknown roles, odd names, an empty choice, missing words and unknown sessions", async () => {
    const id = await session();
    const set = (input: Parameters<typeof stack.setSessionStack>[1]) => stack.setSessionStack(id, input);
    await expect(set({ roles: { layout: "x" }, userWords: "x" })).rejects.toThrow(/Unknown role/);
    await expect(set({ roles: { ux: "../evil" }, userWords: "x" })).rejects.toThrow(/isn't a skill name/);
    await expect(set({ roles: {}, extra: [{ skill: "a b", job: "x" }], userWords: "x" })).rejects.toThrow(
      /isn't a skill name/,
    );
    await expect(set({ roles: {}, extra: [{ skill: "scroll-craft", job: "" }], userWords: "x" })).rejects.toThrow(
      /Say what/,
    );
    await expect(set({ roles: {}, userWords: "x" })).rejects.toThrow(/at least one/);
    await expect(set({ roles: { ux: "ui-ux-pro-max" }, userWords: " " })).rejects.toThrow(/user's answer/);
    await expect(
      stack.setSessionStack("00000000-0000-4000-8000-000000000000", { roles: { ux: "x" }, userWords: "x" }),
    ).rejects.toThrow(/No design session/);
  });
});
