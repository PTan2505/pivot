import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// What the lists of the "Two modes" app read: each session's cover and whose turn it is, and an item's collections.
let tmp: string;
let design: typeof import("../src/design");
let feedback: typeof import("../src/design-feedback");
let resources: typeof import("../src/resources");
let db: typeof import("../src/db/client");

beforeAll(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "pivot-session-list-"));
  Object.assign(process.env, {
    PIVOT_DATA_DIR: path.join(tmp, "data"),
    PIVOT_MIGRATIONS_DIR: path.resolve(__dirname, "../src/db/migrations"),
  });
  delete process.env.DATABASE_URL;
  design = await import("../src/design");
  feedback = await import("../src/design-feedback");
  resources = await import("../src/resources");
  db = await import("../src/db/client");
});

afterAll(async () => {
  await db.closeDb();
  await fs.rm(tmp, { recursive: true, force: true });
});

const page = (t: string) => `<!doctype html><title>${t}</title><h1>${t}</h1>`;
const listed = async (id: string) => (await design.listDesignSessions()).find((s) => s.id === id)!;

describe("a session in the list", () => {
  it("carries its latest round and cover, and waits for the owner only while it is their turn", async () => {
    const { sessionId } = await design.saveDesignBrief({ title: "Plans", milestone: "initial", markdown: "# P" });
    // no mockups yet: nothing to picture, nothing to decide
    expect(await listed(sessionId)).toMatchObject({ latest: null, waiting: false });
    expect(await design.countSessionsWaiting()).toBe(0);

    const one = await design.saveDesignMockups({
      sessionId,
      mockups: [
        { title: "A", html: page("A") },
        { title: "B", html: page("B") },
      ],
    });
    expect(await listed(sessionId)).toMatchObject({
      latest: { round: 1, versions: 2, coverId: one.ids[0] },
      waiting: true,
    });
    expect(await design.countSessionsWaiting()).toBe(1);

    // notes sent: it is the agent's turn until a new round answers them
    const fb = await feedback.addFeedback({ sessionId, round: 1, text: "Show the yearly price." });
    expect((await listed(sessionId)).waiting).toBe(false);
    expect(await design.countSessionsWaiting()).toBe(0);
    const two = await design.saveDesignMockups({
      sessionId,
      addressesFeedback: [fb.id],
      mockups: [{ title: "C", html: page("C") }],
    });
    expect(await listed(sessionId)).toMatchObject({
      latest: { round: 2, versions: 1, coverId: two.ids[0] },
      waiting: true,
    });

    // approved: the approved version is the picture, even from an earlier round, and nothing waits
    await design.recordDesignDecision({
      sessionId,
      kind: "approval",
      source: "owner",
      summary: "B",
      mockupId: one.ids[1],
    });
    expect(await listed(sessionId)).toMatchObject({
      latest: { round: 2, versions: 1, coverId: one.ids[1] },
      waiting: false,
    });
    expect(await design.countSessionsWaiting()).toBe(0);
  });
});

describe("an item in the list", () => {
  it("names the collections it is in", async () => {
    const a = await resources.createResource({ type: "reference", title: "Orbit" });
    const b = await resources.createResource({ type: "reference", title: "Fern" });
    const heroes = await resources.createCollection({ name: "Heroes" });
    const dark = await resources.createCollection({ name: "Dark" });
    await resources.addToCollection(heroes.id, [a.id]);
    await resources.addToCollection(dark.id, [a.id]);
    const items = await resources.listResources({});
    expect(items.find((r) => r.id === a.id)!.collectionIds!.toSorted()).toEqual([heroes.id, dark.id].toSorted());
    expect(items.find((r) => r.id === b.id)!.collectionIds).toEqual([]);
  });
});
