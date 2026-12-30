import { once } from "node:events";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startFakeR2, type FakeR2 } from "./fake-r2";

// Runs the R2 code path against a pretend R2 (fake-r2.ts), so no Cloudflare account is needed.
let tmp: string;
let r2: FakeR2;
let core: {
  storage: typeof import("../src/storage");
  assets: typeof import("../src/assets");
  resources: typeof import("../src/resources");
  context: typeof import("../src/context");
  db: typeof import("../src/db/client");
};

const BUCKET = "pivot-test";

beforeAll(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "pivot-r2-"));
  r2 = await startFakeR2(path.join(tmp, "s3"), BUCKET);
  process.env.PIVOT_DATA_DIR = path.join(tmp, "data");
  process.env.CLAUDE_SKILLS_DIR = path.join(tmp, "skills");
  process.env.CLAUDE_PLUGINS_DIR = path.join(tmp, "plugins");
  process.env.AGENTS_SKILL_LOCK = path.join(tmp, "skill-lock.json");
  process.env.PIVOT_MIGRATIONS_DIR = path.resolve(__dirname, "../src/db/migrations");
  delete process.env.DATABASE_URL;
  Object.assign(process.env, r2.env);
  core = {
    storage: await import("../src/storage"),
    assets: await import("../src/assets"),
    resources: await import("../src/resources"),
    context: await import("../src/context"),
    db: await import("../src/db/client"),
  };
});

afterAll(async () => {
  await core.db.closeDb();
  await r2.close();
  await fs.rm(tmp, { recursive: true, force: true });
});

describe("R2 store", () => {
  it("is selected when the R2 keys are present", () => {
    expect(core.storage.storageMode()).toBe("r2");
  });

  it("round-trips, ranges and deletes objects", async () => {
    const store = core.storage.writeStore();
    expect(await core.storage.checkStore(store)).toMatchObject({ target: `r2://${BUCKET}` });
    await store.put("assets/x/hello.txt", Buffer.from("hello world"), "text/plain");
    expect(await store.size("assets/x/hello.txt")).toBe(11);
    const part = await store.stream("assets/x/hello.txt", { start: 6, end: 10 });
    expect(part?.length).toBe(5);
    expect(await new Response(part!.body).text()).toBe("world");
    await store.delete("assets/x/hello.txt");
    expect(await store.get("assets/x/hello.txt")).toBeNull();
    expect(await store.size("assets/x/hello.txt")).toBeNull();
  });

  // What the cloud build relies on: it polls for a result the builder may be uploading at that moment.
  it("shows an object only once it is fully written", async () => {
    const store = core.storage.writeStore() as InstanceType<typeof core.storage.R2Store>;
    const key = "assets/x/slow.json";
    const url = await store.presign(key, "PUT", { expiresIn: 60, contentType: "application/json" });
    const half = Buffer.from('{"ok":true,');
    const rest = Buffer.from('"bytes":30}');
    const put = http.request(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "Content-Length": half.length + rest.length },
    });
    try {
      const answered = once(put, "response");
      put.write(half);
      // long enough for the server to have the first half
      await new Promise((r) => setTimeout(r, 200));
      expect(await store.get(key)).toBeNull();
      expect(await store.size(key)).toBeNull();

      put.end(rest);
      const [res] = (await answered) as [http.IncomingMessage];
      res.resume();
      expect(res.statusCode).toBe(200);
    } finally {
      // a failure above leaves the upload open, and the server would wait for it to close
      put.destroy();
    }
    expect((await store.get(key))?.toString()).toBe('{"ok":true,"bytes":30}');
    await store.delete(key);
    expect(await store.get(key)).toBeNull();
  });

  // The library asks for many pictures at once and a visitor moves on before they arrive. Each answer nobody reads
  // holds one of the client's 50 connections, so enough of them left every later picture waiting for good.
  it("gives the connection back when whoever asked has gone", async () => {
    const store = core.storage.writeStore();
    const key = "assets/x/left.bin";
    await store.put(key, Buffer.alloc(300_000, 1), "application/octet-stream");
    for (let i = 0; i < 60; i++) {
      const asked = new AbortController();
      await store.stream(key, undefined, asked.signal);
      asked.abort();
    }
    // gone before the store was even asked, or while it was answering
    await expect(store.stream(key, undefined, AbortSignal.abort())).rejects.toThrow();
    const late = new AbortController();
    const pending = store.stream(key, undefined, late.signal);
    late.abort();
    await expect(pending).rejects.toThrow();

    const whole = await store.stream(key);
    expect((await new Response(whole!.body).arrayBuffer()).byteLength).toBe(300_000);
    await store.delete(key);
  }, 15_000);

  it("refuses keys that escape the bucket prefix", async () => {
    await expect(core.storage.writeStore().put("../evil", Buffer.from("x"), "text/plain")).rejects.toThrow(
      /Invalid storage key/,
    );
  });
});

describe("assets on R2", () => {
  it("saves to R2 with a thumbnail, keeps nothing local, and cleans up", async () => {
    const { saveAsset, attachAsset, readAssetBytes, streamThumbnail, materializeAsset } = core.assets;
    const { createResource, purgeResources } = core.resources;
    const png = await sharp({ create: { width: 1600, height: 1000, channels: 3, background: "#1500ff" } })
      .png()
      .toBuffer();

    const asset = await saveAsset({ data: png, fileName: "shot.png" });
    expect(asset.storage).toBe("r2");
    expect((await readAssetBytes(asset))?.equals(png)).toBe(true);
    const thumb = await streamThumbnail(asset);
    expect(thumb?.length).toBeGreaterThan(0);
    // Nothing was written to the local assets folder.
    await expect(fs.access(path.join(process.env.PIVOT_DATA_DIR!, asset.storagePath))).rejects.toThrow();

    const r = await createResource({ type: "media", title: "Indigo" });
    await attachAsset(r.id, asset.id);

    // Clipboard context points at a local cached copy Claude Code can open.
    const clip = await core.context.buildClipboardContext([r.id]);
    const cached = await materializeAsset(asset);
    expect(cached).toContain(path.join("cache", "assets"));
    expect(clip.markdown).toContain(cached!);

    // Export writes the bytes (resized to Claude's 1568px edge) into the bundle.
    const out = await core.context.exportBundle({
      resourceIds: [r.id],
      targetDir: path.join(tmp, "out"),
      bundleName: "r2",
      resizeImages: true,
    });
    const meta = await sharp(path.join(out.path, "assets", "indigo.png")).metadata();
    expect(meta.width).toBe(1568);

    await purgeResources([r.id]);
    expect(await readAssetBytes(asset)).toBeNull();
    await expect(fs.access(cached!)).rejects.toThrow();
    expect(await streamThumbnail(asset)).toBeNull();
  });

  it("moves local files to R2", async () => {
    const { LocalStore } = core.storage;
    const db = await core.db.getDb();
    const { assets } = await import("../src/db/schema");
    // Simulate an asset saved before R2 was configured.
    const local = new LocalStore();
    await local.put("assets/2026-10/legacy.txt", Buffer.from("legacy"), "text/plain");
    const [row] = await db
      .insert(assets)
      .values({
        kind: "text",
        fileName: "legacy.txt",
        storagePath: "assets/2026-10/legacy.txt",
        storage: "local",
        mimeType: "text/plain",
        size: 6,
        sha256: "legacy",
      })
      .returning();

    const result = await core.assets.migrateLocalAssets();
    expect(result).toMatchObject({ moved: 1, missing: [], total: 1 });
    const moved = (await core.assets.getAsset(row.id))!;
    expect(moved.storage).toBe("r2");
    expect((await core.assets.readAssetBytes(moved))?.toString()).toBe("legacy");
    expect(await local.get("assets/2026-10/legacy.txt")).toBeNull();
  });
});

describe("mockups on R2", () => {
  it("keeps a version's HTML in R2 and gives back the exact bytes, also after a move", async () => {
    const design = await import("../src/design");
    const move = await import("../src/mockup-move");
    const { designMockups } = await import("../src/db/schema");
    const { eq } = await import("drizzle-orm");
    const db = await core.db.getDb();
    const font = Buffer.alloc(4000, 7).toString("base64");
    const html = `<style>@font-face{src:url(data:font/woff2;base64,${font})}</style><p>R2 ✓</p>`;
    const { sessionId } = await design.saveDesignBrief({ title: "R2", milestone: "initial", markdown: "## R2" });
    const { ids } = await design.saveDesignMockups({ sessionId, mockups: [{ title: "A", html }] });
    const [row] = await db.select().from(designMockups).where(eq(designMockups.id, ids[0]));
    expect(row).toMatchObject({ html: null, htmlStorage: "r2" });
    expect((await core.storage.writeStore().size(row.htmlKey!))!).toBeGreaterThan(0);
    await expect(fs.access(path.join(process.env.PIVOT_DATA_DIR!, row.htmlKey!))).rejects.toThrow();
    expect((await design.getDesignMockupHtml(ids[0]))!.html).toBe(html);

    // a version saved before the blob store moves to R2 the same way
    const old = `<p>old</p><img src="data:image/png;base64,${Buffer.alloc(3000, 1).toString("base64")}">`;
    const [r] = await db
      .insert(designMockups)
      .values({
        sessionId,
        round: 1,
        n: 2,
        title: "Old",
        html: old,
        digest: design.mockupDigest(old, false),
        roundDigest: "old",
      })
      .returning({ id: designMockups.id });
    expect(await move.moveMockups("copy")).toMatchObject({ done: 1, failed: [] });
    expect(await move.moveMockups("clear", { vacuum: false })).toMatchObject({ done: 1, failed: [] });
    const [moved] = await db.select().from(designMockups).where(eq(designMockups.id, r.id));
    expect(moved).toMatchObject({ html: null, htmlStorage: "r2" });
    expect((await design.getDesignMockupHtml(r.id))!.html).toBe(old);
  });
});
