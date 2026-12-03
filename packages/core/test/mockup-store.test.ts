import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Mockup HTML in the blob store (added 2026-12-03, docs/mockup-storage-plan.md): every reader gets the saved bytes.
let tmp: string;
let dataDir: string;
let store: typeof import("../src/mockup-store");
let move: typeof import("../src/mockup-move");
let design: typeof import("../src/design");
let backup: typeof import("../src/backup");
let db: typeof import("../src/db/client");

beforeAll(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "pivot-mockup-store-"));
  dataDir = path.join(tmp, "data");
  Object.assign(process.env, {
    PIVOT_DATA_DIR: dataDir,
    PIVOT_MIGRATIONS_DIR: path.resolve(__dirname, "../src/db/migrations"),
  });
  delete process.env.DATABASE_URL;
  for (const k of ["R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "R2_ENDPOINT", "R2_ACCOUNT_ID"])
    delete process.env[k];
  store = await import("../src/mockup-store");
  move = await import("../src/mockup-move");
  design = await import("../src/design");
  backup = await import("../src/backup");
  db = await import("../src/db/client");
});

afterAll(async () => {
  await db.closeDb();
  await fs.rm(tmp, { recursive: true, force: true });
});

const b64 = (bytes: number) => crypto.randomBytes(bytes).toString("base64");
const font = b64(3000);
const photo = b64(9000);
const jpeg = b64(2000);
const tiny = b64(30);
/** Base64 that decodes but doesn't encode back the same (its last character carries stray bits). */
const nonCanonical = (() => {
  const p = b64(3001); // 3001 bytes end in "=="
  return p.slice(0, -3) + "B==";
})();

/** A mockup like the real ones: a font and an image embedded twice, small icons, Unicode text, a plain data: URI. */
const sample = (extra = "") => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Brand;src:url(data:font/woff2;base64,${font}) format("woff2")}
.hero{background:url("data:image/webp;base64,${photo}")}
</style></head><body><h1>Café ✓ \u{1F600} 漢字</h1>
<img src="data:image/webp;base64,${photo}" alt="again">
<img src="data:image/png;base64,${tiny}" alt="tiny">
<img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E" alt="url-encoded">
<img src="data:image/jpeg;charset=binary;base64,${jpeg}">
<i data-x="data:application/octet-stream;base64,${nonCanonical}"></i>
<p>Fin ✓</p>${extra}</body></html>`;

const files = async (dir: string) => fs.readdir(path.join(dataDir, dir)).catch(() => [] as string[]);

describe("splitting and joining", () => {
  it("gives back the exact bytes, cutting out only large canonical payloads, each once", () => {
    expect(Buffer.from(nonCanonical, "base64").toString("base64")).not.toBe(nonCanonical);
    const html = sample();
    const { skeleton, parts, blobs } = store.splitMockupHtml(html);
    // the font, the photo (twice, one blob) and the 2,000-byte JPEG; not the tiny PNG or the non-canonical payload
    expect(parts).toHaveLength(4);
    expect(blobs.size).toBe(3);
    expect(skeleton).toContain(nonCanonical);
    expect(skeleton).toContain("%3Csvg");
    expect(skeleton).not.toContain(photo);
    expect(store.joinMockupHtml(skeleton, parts, (sha) => blobs.get(sha) ?? null)).toBe(html);
  });

  it("leaves HTML without embeds as it is, and rejects a malformed part list", () => {
    const plain = "<p>Hello ✓</p>";
    expect(store.splitMockupHtml(plain)).toMatchObject({ skeleton: plain, parts: [] });
    expect(() => store.joinMockupHtml("abc", [{ at: 9, sha256: "0".repeat(64) }], () => Buffer.from("x"))).toThrow(
      "malformed",
    );
    expect(() => store.joinMockupHtml("abc", [{ at: 1, sha256: "../x" }], () => Buffer.from("x"))).toThrow("malformed");
  });
});

describe("saving and reading mockups", () => {
  const exploring = async (title: string, versions: { title: string; html: string; interactive?: boolean }[]) => {
    const { sessionId } = await design.saveDesignBrief({ title, milestone: "initial", markdown: `## ${title}` });
    const { ids } = await design.saveDesignMockups({ sessionId, mockups: versions });
    return { sessionId, ids };
  };
  const rowOf = async (id: string) => {
    const { designMockups } = await import("../src/db/schema");
    const { eq } = await import("drizzle-orm");
    const [r] = await (await db.getDb()).select().from(designMockups).where(eq(designMockups.id, id));
    return r;
  };

  it("keeps a new version in the blob store, not the database, and serves the exact bytes", async () => {
    const html = sample();
    const big = sample(`<!--${"z".repeat(1_900_000)}-->`);
    const { ids } = await exploring("Stored", [
      { title: "A", html },
      { title: "B", html, interactive: true },
      { title: "Big", html: big },
    ]);
    const row = await rowOf(ids[0]);
    expect(row.html).toBeNull();
    expect(row).toMatchObject({ htmlStorage: "local", htmlBytes: Buffer.byteLength(html) });
    expect(row.htmlKey).toMatch(/^mockup-html\/[0-9a-f]{64}\.html\.gz$/);
    expect((await design.getDesignMockupHtml(ids[0]))!.html).toBe(html);
    expect((await design.getDesignMockupHtml(ids[1]))!.html).toBe(html);
    expect((await design.getDesignMockupHtml(ids[2]))!.html).toBe(big);
    // the same skeleton and blobs are stored once for A and B
    expect((await rowOf(ids[1])).htmlKey).toBe(row.htmlKey);
    expect(await files("mockup-blobs")).toHaveLength(3);
    const s = (await design.getDesignSession((await rowOf(ids[0])).sessionId))!;
    expect(s.mockups.map((m) => m.digest)).toEqual([
      design.mockupDigest(html, false),
      design.mockupDigest(html, true),
      design.mockupDigest(big, false),
    ]);
  });

  it("never serves a stored version whose files changed or are gone, even from its cache", async () => {
    const html = sample("<p>tamper</p>");
    const { ids } = await exploring("Tampered", [{ title: "A", html }]);
    const row = await rowOf(ids[0]);
    // a cached copy is used only while it still matches the digest
    expect((await design.getDesignMockupHtml(ids[0]))!.html).toBe(html);
    const cacheFile = path.join(dataDir, "cache", "assets", `mockup-${row.digest}.html`);
    await fs.writeFile(cacheFile, "<p>not it</p>");
    expect((await design.getDesignMockupHtml(ids[0]))!.html).toBe(html);
    // a changed skeleton (the cache emptied, as after a week)
    await fs.rm(cacheFile);
    const skeletonFile = path.join(dataDir, row.htmlKey!);
    const original = await fs.readFile(skeletonFile);
    const zlib = await import("node:zlib");
    // one character changed, same length, so the part list still fits
    const changed = zlib.gunzipSync(original).toString("utf8").replace("Fin", "Fun");
    await fs.writeFile(skeletonFile, zlib.gzipSync(Buffer.from(changed)));
    await expect(design.getDesignMockupHtml(ids[0])).rejects.toThrow("no longer matches");
    // a missing one
    await fs.rm(skeletonFile);
    await expect(design.getDesignMockupHtml(ids[0])).rejects.toThrow("missing");
    await fs.writeFile(skeletonFile, original);
    expect((await design.getDesignMockupHtml(ids[0]))!.html).toBe(html);
  });

  it("keeps a version in the database when the blob store can't take it", async () => {
    const blocker = path.join(dataDir, "mockup-html");
    const moved = path.join(dataDir, "mockup-html-aside");
    await fs.rename(blocker, moved);
    await fs.writeFile(blocker, "not a folder");
    try {
      const html = "<p>no store</p>";
      const { ids } = await exploring("No store", [{ title: "A", html }]);
      expect(await rowOf(ids[0])).toMatchObject({ html, htmlKey: null });
      expect((await design.getDesignMockupHtml(ids[0]))!.html).toBe(html);
    } finally {
      await fs.rm(blocker);
      await fs.rename(moved, blocker);
    }
  });

  it("puts whole HTML in a backup, never the store's keys, and stores it again on restore", async () => {
    const html = sample("<p>backup</p>");
    const { ids } = await exploring("Backed up", [{ title: "A", html }]);
    const made = await backup.createBackup({ targetDir: path.join(tmp, "backup") });
    const data = JSON.parse(await fs.readFile(path.join(made.path, "data.json"), "utf8"));
    const m = data.designMockups.find((x: { id: string }) => x.id === ids[0]);
    expect(m.html).toBe(html);
    expect(m).not.toHaveProperty("htmlKey");
    expect(m).not.toHaveProperty("htmlParts");
    // a file naming store keys of its own is ignored: only the HTML is restored
    m.htmlKey = "mockup-html/../../etc/passwd";
    m.htmlParts = [{ at: 0, sha256: "f".repeat(64) }];
    await fs.writeFile(path.join(made.path, "data.json"), JSON.stringify(data));
    const { designMockups } = await import("../src/db/schema");
    const { eq } = await import("drizzle-orm");
    await (await db.getDb()).delete(designMockups).where(eq(designMockups.id, ids[0]));
    await backup.restoreBackup(made.path);
    const back = await rowOf(ids[0]);
    expect(back.html).toBeNull();
    expect(back.htmlKey).toMatch(/^mockup-html\/[0-9a-f]{64}\.html\.gz$/);
    expect((await design.getDesignMockupHtml(ids[0]))!.html).toBe(html);
  });
});

describe("moving versions saved before the blob store", () => {
  it("copies, checks, clears and puts back, keeping every version's bytes", async () => {
    const { designMockups } = await import("../src/db/schema");
    const { eq, inArray } = await import("drizzle-orm");
    const d = await db.getDb();
    const { sessionId } = await design.saveDesignBrief({ title: "Old", milestone: "initial", markdown: "## Old" });
    const old = [sample("<p>old 1</p>"), sample("<p>old 2</p>"), "<p>no embeds</p>"];
    const rows = await d
      .insert(designMockups)
      .values(
        old.map((html, i) => ({
          sessionId,
          round: 1,
          n: i + 1,
          title: `Old ${i + 1}`,
          html,
          digest: design.mockupDigest(html, false),
          roundDigest: "legacy",
        })),
      )
      .returning({ id: designMockups.id });
    const ids = rows.map((r) => r.id);
    // one whose HTML no longer matches its digest is never copied
    const [bad] = await d
      .insert(designMockups)
      .values({ sessionId, round: 1, n: 4, title: "Bad", html: "<p>b</p>", digest: "0".repeat(64), roundDigest: "x" })
      .returning({ id: designMockups.id });
    const served = async () => Promise.all(ids.map(async (id) => (await design.getDesignMockupHtml(id))!.html));
    expect(await served()).toEqual(old);

    const dry = await move.moveMockups("dry-run");
    // these four, and the version kept inline when the store failed above
    expect(dry.inDatabaseOnly).toBe(5);
    expect(dry.estimate!.htmlBytes).toBeGreaterThan(dry.estimate!.skeletonGzipBytes);
    expect(
      await d.select({ k: designMockups.htmlKey }).from(designMockups).where(inArray(designMockups.id, ids)),
    ).toEqual(ids.map(() => ({ k: null })));

    const copy = await move.moveMockups("copy");
    expect(copy.done).toBe(4);
    expect(copy.failed).toEqual([{ id: bad.id, reason: expect.stringContaining("doesn't match its digest") }]);
    expect((await move.moveMockups("copy")).done).toBe(0); // runs again without doing anything twice
    const both = await d.select().from(designMockups).where(inArray(designMockups.id, ids));
    expect(both.every((r) => r.html !== null && r.htmlKey !== null)).toBe(true);
    expect(await served()).toEqual(old);

    const verify = await move.moveMockups("verify");
    expect(verify.failed).toEqual([]);
    expect(verify.done).toBeGreaterThanOrEqual(3);

    const clear = await move.moveMockups("clear");
    expect(clear.done).toBe(4);
    expect(clear.failed).toEqual([]);
    expect(clear.vacuumed).toBe(true);
    const cleared = await d.select().from(designMockups).where(inArray(designMockups.id, ids));
    expect(cleared.every((r) => r.html === null)).toBe(true);
    expect((await d.select().from(designMockups).where(eq(designMockups.id, bad.id)))[0].html).toBe("<p>b</p>");
    expect(await served()).toEqual(old);

    const inline = await move.moveMockups("inline");
    expect(inline.done).toBeGreaterThanOrEqual(3);
    const back = await d.select().from(designMockups).where(inArray(designMockups.id, ids));
    expect(back.map((r) => r.html)).toEqual(expect.arrayContaining(old));
    expect(await served()).toEqual(old);
  });

  it("refuses to clear a version whose stored copy differs from the database", async () => {
    const { designMockups } = await import("../src/db/schema");
    const { eq } = await import("drizzle-orm");
    const d = await db.getDb();
    const { sessionId } = await design.saveDesignBrief({ title: "Drift", milestone: "initial", markdown: "## D" });
    const html = sample("<p>drift</p>");
    const [r] = await d
      .insert(designMockups)
      .values({
        sessionId,
        round: 1,
        n: 1,
        title: "D",
        html,
        digest: design.mockupDigest(html, false),
        roundDigest: "d",
      })
      .returning({ id: designMockups.id });
    await move.moveMockups("copy");
    const [row] = await d.select().from(designMockups).where(eq(designMockups.id, r.id));
    // its blob changes in the store after the copy
    const blob = path.join(dataDir, store.mockupBlobKey(row.htmlParts![0].sha256));
    const original = await fs.readFile(blob);
    await fs.writeFile(blob, Buffer.from("changed"));
    try {
      const clear = await move.moveMockups("clear", { vacuum: false });
      expect(clear.failed).toContainEqual({ id: r.id, reason: expect.stringContaining("differs") });
      expect((await d.select().from(designMockups).where(eq(designMockups.id, r.id)))[0].html).toBe(html);
    } finally {
      await fs.writeFile(blob, original);
    }
  });
});
