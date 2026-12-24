// The page and the agent's watcher poll a design session for hours: PIVOT answers them from memory until something is
// written, so a serverless Postgres can suspend. clock-skew.pg.test.ts checks the same on a real PostgreSQL server.
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

let tmp: string;
let design: typeof import("../src/design");
let resources: typeof import("../src/resources");
let client: typeof import("../src/db/client");
let cache: typeof import("../src/db/read-cache");
let queries: string[];

beforeAll(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "pivot-reads-"));
  Object.assign(process.env, {
    PIVOT_DATA_DIR: path.join(tmp, "data"),
    PIVOT_MIGRATIONS_DIR: path.resolve(__dirname, "../src/db/migrations"),
  });
  delete process.env.DATABASE_URL;
  design = await import("../src/design");
  resources = await import("../src/resources");
  client = await import("../src/db/client");
  cache = await import("../src/db/read-cache");
  const { session } = (await client.getDb()) as unknown as {
    session: { prepareQuery: (q: { sql: string }, ...rest: unknown[]) => unknown };
  };
  const prepare = session.prepareQuery;
  session.prepareQuery = (q, ...rest) => {
    queries.push(q.sql);
    return prepare(q, ...rest);
  };
  queries = [];
});
afterEach(() => vi.useRealTimers());
afterAll(async () => {
  await client.closeDb();
  await fs.rm(tmp, { recursive: true, force: true });
});

const brief = (title: string) => design.saveDesignBrief({ title, milestone: "initial", markdown: "# Brief" });
const HTML = (t: string) => `<!doctype html><html><body><h1>${t}</h1></body></html>`;

describe("a design session that is polled", () => {
  it("is read from the database once, however often it is asked for and by however many at once", async () => {
    const { sessionId } = await brief("Polled");
    queries = [];
    const all = await Promise.all([1, 2, 3].map(() => design.watchDesignSession(sessionId)));
    const once = queries.length;
    expect(once).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) all.push(await design.watchDesignSession(sessionId));
    expect(queries).toHaveLength(once);
    expect(all.every((s) => s === all[0])).toBe(true);
    expect(all[0]).toEqual(await design.getDesignSession(sessionId));
  });

  it("shows every change at once: a proposed reference, a round, an approval, a status, a deleted reference", async () => {
    const candidates = await import("../src/design-candidates");
    const { sessionId } = await brief("Changing");
    const ref = await resources.createResource({ type: "reference", title: "Ref", sourceUrl: "https://a.dev" });
    const same = async () => {
      const seen = await design.watchDesignSession(sessionId);
      expect(seen).toEqual(await design.getDesignSession(sessionId));
      return seen!;
    };
    await same();
    await candidates.addCandidates(sessionId, [{ resourceId: ref.id, why: "x" }]);
    expect((await same()).candidates).toHaveLength(1);
    await resources.updateResource(ref.id, { title: "Renamed" });
    await same();
    const { ids } = await design.saveDesignMockups({ sessionId, mockups: [{ title: "One", html: HTML("One") }] });
    expect((await same()).mockups).toHaveLength(1);
    await design.approveDesignMockup(ids[0], "", design.mockupDigest(HTML("One")));
    expect((await same()).status).toBe("approved");
    await design.setDesignSessionStatus(sessionId, "building");
    expect((await same()).status).toBe("building");
    await resources.purgeResources([ref.id]);
    await same();
  });

  it("keeps nothing for a session that doesn't exist", async () => {
    const id = crypto.randomUUID();
    expect(await design.watchDesignSession(id)).toBeNull();
    queries = [];
    await design.watchDesignSession(id);
    expect(queries.length).toBeGreaterThan(0);
  });
});

describe("cachedRead", () => {
  const write = async (during?: () => Promise<unknown>) => {
    const db = await client.getDb();
    await db.transaction(async () => void (await during?.()));
  };

  it("never keeps what was read while a write ran, whichever started first", async () => {
    let n = 0;
    const load = async () => ++n;
    // read during a write
    await write(async () => expect(await cache.cachedRead("during", load)).toBe(1));
    expect(await cache.cachedRead("during", load)).toBe(2);
    expect(await cache.cachedRead("during", load)).toBe(2);
    // a write starts and ends while a read loads: that read isn't kept, and later ones don't join it
    let finish!: () => void;
    const slow = cache.cachedRead("slow", () => new Promise<string>((r) => (finish = () => r("before"))));
    await write();
    expect(await cache.cachedRead("slow", async () => "after")).toBe("after");
    finish();
    expect(await slow).toBe("before");
    expect(await cache.cachedRead("slow", async () => "again")).toBe("after");
  });

  it("a write that fails still counts, and a failed read or a refused value is read again", async () => {
    let n = 0;
    const load = async () => ++n;
    await cache.cachedRead("k", load);
    await expect(write(() => Promise.reject(new Error("rolled back")))).rejects.toThrow("rolled back");
    expect(await cache.cachedRead("k", load)).toBe(2);
    await expect(cache.cachedRead("bad", () => Promise.reject(new Error("down")))).rejects.toThrow("down");
    expect(await cache.cachedRead("bad", async () => "up")).toBe("up");
    const refuse = () => false;
    await cache.cachedRead("refused", load, refuse);
    expect(await cache.cachedRead("refused", load, refuse)).toBe(4);
  });

  it("reads again after half an hour, for a change made by another program", async () => {
    let n = 0;
    const load = async () => ++n;
    vi.useFakeTimers({ toFake: ["Date"] });
    await cache.cachedRead("old", load);
    vi.setSystemTime(Date.now() + cache.READ_MAX_AGE_MS - 1000);
    expect(await cache.cachedRead("old", load)).toBe(1);
    vi.setSystemTime(Date.now() + 2000);
    expect(await cache.cachedRead("old", load)).toBe(2);
  });
});
