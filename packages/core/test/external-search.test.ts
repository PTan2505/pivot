import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import S3rver from "s3rver";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { BlobStore } from "../src/storage";

// Catalogs persist in R2; here R2 is s3rver, a local S3-compatible server, so no Cloudflare account is needed.
let tmp: string;
let server: S3rver;
let realStore: () => BlobStore;
let r2Gets = 0;
let r2Puts = 0;
let r2Down = false;
let ext: typeof import("../src/external-search");
let resources: typeof import("../src/resources");
let settings: typeof import("../src/settings");
let db: typeof import("../src/db/client");

const FIXTURES = path.resolve(__dirname, "fixtures/catalogs");
const files: Record<string, string> = {
  "https://magicui.design/r/registry.json": "magicui-registry.json",
  "https://magicui.design/sitemap.xml": "magicui-sitemap.xml",
  "https://magicui.design/llms.txt": "magicui-llms.txt",
  "https://reactbits.dev/r/registry.json": "reactbits-registry.json",
  "https://reactbits.dev/sitemap.xml": "reactbits-sitemap.xml",
  "https://ui.shadcn.com/r/index.json": "shadcn-index.json",
  "https://canvasui.dev/r/registry.json": "canvasui-registry.json",
  "https://canvasui.dev/sitemap.xml": "canvasui-sitemap.xml",
};
let calls: string[] = [];
let offline = new Set<string>();
let overrides: Record<string, string> = {};
let clock = Date.parse("2026-11-01T10:00:00Z");

beforeAll(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "pivot-hybrid-"));
  Object.assign(process.env, {
    PIVOT_DATA_DIR: path.join(tmp, "data"),
    PIVOT_MIGRATIONS_DIR: path.resolve(__dirname, "../src/db/migrations"),
  });
  delete process.env.DATABASE_URL;
  server = new S3rver({
    port: 0,
    address: "127.0.0.1",
    silent: true,
    directory: path.join(tmp, "s3"),
    configureBuckets: [{ name: "pivot-hybrid", configs: [] }],
  });
  const { port } = (await server.run()) as { port: number };
  delete process.env.R2_ACCOUNT_ID;
  Object.assign(process.env, {
    R2_ACCESS_KEY_ID: "S3RVER",
    R2_SECRET_ACCESS_KEY: "S3RVER",
    R2_BUCKET: "pivot-hybrid",
    R2_ENDPOINT: `http://127.0.0.1:${port}`,
  });
  ext = await import("../src/external-search");
  // count R2 requests, and break them on demand
  realStore = ext.externalSearchDeps.store;
  ext.externalSearchDeps.store = () => {
    const store = realStore();
    return {
      ...store,
      get: async (key: string) => {
        r2Gets++;
        if (r2Down) throw new Error("connect ECONNREFUSED");
        return store.get(key);
      },
      put: async (key: string, data: Buffer, type: string) => {
        r2Puts++;
        if (r2Down) throw new Error("connect ECONNREFUSED");
        return store.put(key, data, type);
      },
    } as BlobStore;
  };
  resources = await import("../src/resources");
  settings = await import("../src/settings");
  db = await import("../src/db/client");
  ext.externalSearchDeps.now = () => clock;
  ext.externalSearchDeps.fetchText = async (url: string) => {
    calls.push(url);
    if (offline.has(url)) throw new Error("HTTP 503");
    if (url in overrides) return overrides[url];
    const name = files[url];
    if (!name) throw new Error(`unexpected request to ${url}`);
    return fs.readFile(path.join(FIXTURES, name), "utf8");
  };
});

afterAll(async () => {
  await db.closeDb();
  await server.close();
  await fs.rm(tmp, { recursive: true, force: true });
});

beforeEach(async () => {
  calls = [];
  offline = new Set();
  overrides = {};
  clock = Date.parse("2026-11-01T10:00:00Z");
  ext.resetCatalogMemory();
  r2Down = false;
  await clearR2();
  r2Gets = 0;
  r2Puts = 0;
  for (const id of ["magicui", "reactbits", "shadcn", "canvasui"] as const) await settings.setProviderEnabled(id, true);
});

const key = (id: string) => `external-catalogs/v1/${id}.json`;
const inR2 = async (id: string) => {
  const buf = await realStore().get(key(id));
  return buf ? JSON.parse(buf.toString("utf8")) : null;
};
async function clearR2() {
  for (const id of ["magicui", "reactbits", "shadcn", "canvasui"]) await realStore().delete(key(id));
}
/** Every file under the data folder, to prove nothing about catalogs is written to local disk. */
async function localFiles(dir = path.join(tmp, "data")): Promise<string[]> {
  const out: string[] = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await localFiles(full)));
    else out.push(path.relative(path.join(tmp, "data"), full));
  }
  return out;
}

const first = (page: Awaited<ReturnType<typeof ext.externalSearch>>, id: string) =>
  page.providers.find((p) => p.id === id)!;

describe("hybrid search: external providers", () => {
  it("only uses free providers that need no key (cost guard)", () => {
    expect(ext.DIRECT_PROVIDERS.map((p) => p.id)).toEqual(["magicui", "reactbits", "shadcn", "canvasui"]);
    for (const p of ext.DIRECT_PROVIDERS) {
      expect(p.access).toBe("free");
      expect(p.auth).toBe("none");
      for (const url of [p.catalogUrl, p.sitemapUrl].filter(Boolean) as string[]) {
        expect(new URL(url).protocol).toBe("https:");
        expect(new URL(url).hostname.replace(/^www\./, "")).toBe(p.host);
      }
    }
    // no provider settings take a key, a token or a URL ("store" is PIVOT's own R2, where catalogs persist)
    expect(Object.keys(ext.externalSearchDeps).sort()).toEqual([
      "fetchText",
      "maxAgeMs",
      "minRefreshMs",
      "now",
      "store",
    ]);
  });

  it("syncs a catalog once, then searches it locally with no network and no database writes", async () => {
    const before = (await resources.listResources({})).length;
    const page = await ext.externalSearch({ query: "marquee", providers: ["magicui"] });
    expect(calls).toEqual([
      "https://magicui.design/r/registry.json",
      "https://magicui.design/sitemap.xml",
      "https://magicui.design/llms.txt",
    ]);
    const magic = first(page, "magicui");
    expect(magic.status).toBe("ok");
    expect(magic.results[0]).toMatchObject({
      kind: "external",
      verified: true,
      title: "Marquee",
      url: "https://magicui.design/docs/components/marquee",
      linkVerified: true,
      licence: { name: "MIT" },
      attribution: "Magic UI (magicui.design) · MIT",
      saved: null,
    });

    calls = [];
    for (const q of ["border beam", "animated list", "number ticker", "zzzz qqq"]) {
      const p = first(await ext.externalSearch({ query: q, providers: ["magicui"] }), "magicui");
      if (q === "zzzz qqq") expect(p.results).toEqual([]);
      else expect(p.results[0].title.toLowerCase()).toBe(q);
    }
    expect(calls).toEqual([]);
    expect((await resources.listResources({})).length).toBe(before);
  });

  it("maps every result to a confirmed page, titles untitled items, and never indexes examples", async () => {
    const magic = first(await ext.externalSearch({ query: "tweet", providers: ["magicui"], limit: 20 }), "magicui");
    expect(magic.results.map((r) => [r.externalId, r.url])).toEqual([
      ["client-tweet-card", "https://magicui.design/docs/components/tweet-card"],
      ["tweet-card", "https://magicui.design/docs/components/tweet-card"],
    ]);
    const cursor = first(await ext.externalSearch({ query: "smooth cursor", providers: ["magicui"] }), "magicui");
    expect(cursor.results[0].title).toBe("Smooth Cursor");
    const demo = first(await ext.externalSearch({ query: "marquee demo", providers: ["magicui"] }), "magicui");
    expect(demo.results.map((r) => r.externalId)).not.toContain("marquee-demo");
  });

  it("merges React Bits variants into one component and links its page from the sitemap", async () => {
    const page = await ext.externalSearch({ query: "ascii", providers: ["reactbits"] });
    const rb = first(page, "reactbits");
    expect(rb.results).toHaveLength(1);
    expect(rb.results[0]).toMatchObject({
      externalId: "ASCIIText",
      title: "ASCII Text",
      url: "https://reactbits.dev/text-animations/ascii-text",
      linkVerified: true,
      categories: ["Text Animations"],
      licence: { name: "MIT + Commons Clause" },
    });
    // a component the sitemap doesn't list links to the catalog, marked as not confirmed; sounds aren't components
    const all = first(await ext.externalSearch({ query: "eye", providers: ["reactbits"] }), "reactbits");
    expect(all.results[0]).toMatchObject({ externalId: "EvilEye", url: "https://reactbits.dev/", linkVerified: false });
    const sound = first(await ext.externalSearch({ query: "sound engine", providers: ["reactbits"] }), "reactbits");
    expect(sound.results).toEqual([]);
  });

  it("keeps one Canvas UI result per effect, from its React build, linked to its docs page", async () => {
    const cu = first(await ext.externalSearch({ query: "ascii", providers: ["canvasui"] }), "canvasui");
    expect(cu.results).toHaveLength(1);
    expect(cu.results[0]).toMatchObject({
      externalId: "asciify",
      title: "Asciify",
      url: "https://canvasui.dev/docs/components/asciify",
      linkVerified: true,
      licence: { name: "MIT + Commons Clause" },
    });
    // twelve builds per effect (six frameworks, two renderers) are one result each
    const bend = first(await ext.externalSearch({ query: "bend", providers: ["canvasui"] }), "canvasui");
    expect(bend.results.map((r) => r.externalId)).toEqual(["bend"]);
    // an effect whose docs page the sitemap doesn't list links to the gallery, marked as not confirmed
    const grid = first(await ext.externalSearch({ query: "grid", providers: ["canvasui"] }), "canvasui");
    expect(grid.results.find((r) => r.externalId === "grid")).toMatchObject({
      url: "https://canvasui.dev/components",
      linkVerified: false,
    });
  });

  it("takes shadcn/ui's own docs links", async () => {
    const sh = first(await ext.externalSearch({ query: "accordion", providers: ["shadcn"] }), "shadcn");
    expect(sh.results[0]).toMatchObject({
      title: "Accordion",
      url: "https://ui.shadcn.com/docs/components/radix/accordion",
      linkVerified: true,
    });
  });

  it("resyncs after a day, keeps the last good copy when that fails, and reports a provider with none", async () => {
    await ext.externalSearch({ query: "globe", providers: ["magicui"] });
    calls = [];
    clock += 23 * 60 * 60 * 1000;
    await ext.externalSearch({ query: "globe", providers: ["magicui"] });
    expect(calls).toEqual([]);

    clock += 2 * 60 * 60 * 1000;
    offline.add("https://magicui.design/r/registry.json");
    const stale = first(await ext.externalSearch({ query: "globe", providers: ["magicui"] }), "magicui");
    expect(stale.status).toBe("stale");
    expect(stale.message).toContain("503");
    expect(stale.results[0].title).toBe("Globe");

    // the copy survives a restart: it comes back from storage, not memory
    ext.resetCatalogMemory();
    offline = new Set(["https://ui.shadcn.com/r/index.json"]);
    const page = await ext.externalSearch({ query: "globe" });
    expect(first(page, "magicui").status).toBe("ok");
    expect(first(page, "shadcn")).toMatchObject({ status: "unavailable", results: [] });
  });

  it("refuses broken catalogs and catalogs that carry code, without failing the search", async () => {
    overrides["https://magicui.design/r/registry.json"] = "<title>Just a moment…</title>";
    expect(first(await ext.externalSearch({ query: "x", providers: ["magicui"] }), "magicui")).toMatchObject({
      status: "unavailable",
      message: expect.stringContaining("isn't JSON"),
    });
    ext.resetCatalogMemory();
    overrides["https://magicui.design/r/registry.json"] = JSON.stringify({
      items: [{ name: "leaky", type: "registry:ui", files: [{ path: "a.tsx", content: "export {}" }] }],
    });
    expect(first(await ext.externalSearch({ query: "leaky", providers: ["magicui"] }), "magicui").message).toContain(
      "never stores",
    );
    ext.resetCatalogMemory();
    overrides["https://magicui.design/r/registry.json"] = JSON.stringify({
      items: [{ name: "../etc/passwd", type: "registry:ui", title: "<b>x</b>" }],
    });
    expect(first(await ext.externalSearch({ query: "x", providers: ["magicui"] }), "magicui").status).toBe(
      "unavailable",
    );
  });

  it("strips markup from catalog text", async () => {
    overrides["https://magicui.design/llms.txt"] = "- [Evil](https://magicui.design/docs/components/evil): listed";
    overrides["https://magicui.design/r/registry.json"] = JSON.stringify({
      items: [
        {
          name: "evil",
          type: "registry:ui",
          title: "<img src=x onerror=alert(1)>Evil",
          description: `<script>alert(1)</script>${"long ".repeat(200)}`,
        },
      ],
    });
    const r = first(await ext.externalSearch({ query: "evil", providers: ["magicui"] }), "magicui").results[0];
    expect(r.title).toBe("Evil");
    expect(r.description).not.toMatch(/[<>]/);
    expect(r.description.length).toBeLessThanOrEqual(280);
  });

  it("marks results already in the library, skips switched-off providers and refreshes at most once a minute", async () => {
    const saved = await resources.createResource({
      type: "reference",
      title: "Marquee",
      sourceUrl: "https://magicui.design/docs/components/marquee/",
    });
    const magic = first(await ext.externalSearch({ query: "marquee", providers: ["magicui"] }), "magicui");
    expect(magic.results[0].saved).toEqual({ resourceId: saved.id });

    await settings.setProviderEnabled("reactbits", false);
    calls = [];
    const page = await ext.externalSearch({ query: "blob" });
    expect(first(page, "reactbits")).toMatchObject({ status: "disabled", results: [] });
    expect(calls.some((u) => u.includes("reactbits"))).toBe(false);
    expect((await ext.listDirectProviders()).find((p) => p.id === "reactbits")?.enabled).toBe(false);

    calls = [];
    // synced moments ago: nothing is downloaded, and the answer says so instead of claiming a refresh
    const blocked = await ext.refreshCatalog("magicui");
    expect(calls).toEqual([]);
    expect(blocked).toMatchObject({ status: "ok", refreshed: false });
    expect(blocked.retryInMs).toBeGreaterThan(0);
    clock += 2 * 60 * 1000;
    const refreshed = await ext.refreshCatalog("magicui");
    expect(calls).toContain("https://magicui.design/r/registry.json");
    expect(refreshed).toMatchObject({ status: "ok", refreshed: true, items: 10 });
    expect(refreshed).not.toHaveProperty("retryInMs");
  });

  it("lists link-outs for sites without a catalog, never as verified results, and validates the query", async () => {
    const page = await ext.externalSearch({ query: "pricing table", providers: ["magicui"] });
    expect(page.linkOuts.length).toBeGreaterThan(0);
    for (const l of page.linkOuts) {
      expect(l).toMatchObject({ kind: "linkOut", verified: false });
      expect(l.searchUrl).toMatch(/^https:\/\//);
    }
    const hosts = page.linkOuts.map((l) => l.host);
    expect(hosts).toContain("dribbble.com");
    // paid sources stay link-outs; the direct providers never appear as one
    expect(hosts).toContain("mobbin.com");
    expect(hosts.some((h) => ["magicui.design", "reactbits.dev", "ui.shadcn.com", "canvasui.dev"].includes(h))).toBe(
      false,
    );

    await expect(ext.externalSearch({ query: "  " })).rejects.toThrow(/Type something/);
    await expect(ext.externalSearch({ query: "x".repeat(121) })).rejects.toThrow(/120/);
  });

  it("keeps catalogs in R2 under their own keys, never on local disk, and searches from memory", async () => {
    const before = await localFiles();
    const magic = first(await ext.externalSearch({ query: "marquee", providers: ["magicui"] }), "magicui");
    expect(magic.status).toBe("ok");
    expect(r2Gets).toBe(1); // nothing in memory: R2 was asked once, had nothing
    expect(r2Puts).toBe(1); // synced from the provider, written once
    const saved = await inR2("magicui");
    expect(saved.items.length).toBe(10);
    // nothing about catalogs on local disk (the database's own files may change)
    const added = (await localFiles()).filter((f) => !before.includes(f) && !f.startsWith("db"));
    expect(added).toEqual([]);
    expect((await localFiles()).some((f) => f.includes("catalog"))).toBe(false);

    // repeated searches: memory only, no R2 and no provider requests
    calls = [];
    for (const q of ["globe", "border beam", "number ticker"]) {
      await ext.externalSearch({ query: q, providers: ["magicui"] });
    }
    expect([r2Gets, r2Puts, calls.length]).toEqual([1, 1, 0]);

    // after a restart the catalog comes back from R2 once, not from the provider
    ext.resetCatalogMemory();
    calls = [];
    expect(first(await ext.externalSearch({ query: "globe", providers: ["magicui"] }), "magicui").status).toBe("ok");
    await ext.externalSearch({ query: "marquee", providers: ["magicui"] });
    expect([r2Gets, r2Puts, calls.length]).toEqual([2, 1, 0]);
  });

  it("uses the catalog in memory when R2 fails, and reports the provider unavailable when there is none", async () => {
    await ext.externalSearch({ query: "marquee", providers: ["magicui"] });
    r2Down = true;
    // in memory: R2 isn't needed
    expect(first(await ext.externalSearch({ query: "globe", providers: ["magicui"] }), "magicui").status).toBe("ok");
    // after a restart with R2 down: no catalog, and the provider says why (no download, no local fallback)
    ext.resetCatalogMemory();
    calls = [];
    const down = first(await ext.externalSearch({ query: "globe", providers: ["magicui"] }), "magicui");
    expect(down).toMatchObject({ status: "unavailable", results: [] });
    expect(down.message).toMatch(/catalog storage \(R2\) couldn't be read/);
    expect(calls).toEqual([]);
    expect((await localFiles()).some((f) => f.includes("catalog"))).toBe(false);
  });

  it("keeps a fresh sync in memory when R2 can't store it, and keeps the last valid copy when a refresh fails", async () => {
    // R2 answers reads (nothing there) but refuses the write: results still come, with a note
    const store = ext.externalSearchDeps.store;
    ext.externalSearchDeps.store = () => ({
      ...store(),
      put: async () => {
        throw new Error("AccessDenied");
      },
    });
    try {
      const magic = first(await ext.externalSearch({ query: "marquee", providers: ["magicui"] }), "magicui");
      expect(magic.status).toBe("ok");
      expect(magic.message).toMatch(/Saved in memory only; R2 couldn't store it \(AccessDenied\)/);
      expect(magic.results[0].title).toBe("Marquee");
      expect(await inR2("magicui")).toBeNull();
    } finally {
      ext.externalSearchDeps.store = store;
    }
    // a valid copy in R2, then the provider fails a day later: the copy answers, marked stale, and R2 keeps it
    ext.resetCatalogMemory();
    await ext.externalSearch({ query: "marquee", providers: ["magicui"] });
    const putsBefore = r2Puts;
    clock += 25 * 60 * 60 * 1000;
    offline.add("https://magicui.design/r/registry.json");
    const stale = first(await ext.externalSearch({ query: "marquee", providers: ["magicui"] }), "magicui");
    expect(stale.status).toBe("stale");
    expect(r2Puts).toBe(putsBefore);
    expect((await inR2("magicui")).items.length).toBe(10);
  });

  it("refuses to run without R2 instead of falling back to local disk", async () => {
    const saved = { ...process.env };
    for (const k of ["R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "R2_ENDPOINT"]) delete process.env[k];
    try {
      calls = [];
      const magic = first(await ext.externalSearch({ query: "marquee", providers: ["magicui"] }), "magicui");
      expect(magic).toMatchObject({ status: "unavailable", results: [] });
      expect(magic.message).toMatch(/R2 isn't configured/);
      expect(calls).toEqual([]);
      expect((await localFiles()).some((f) => f.includes("catalog"))).toBe(false);
    } finally {
      Object.assign(process.env, saved);
    }
  });

  it("keeps only Magic UI components its own free list names, and fails safely when the list can't be read", async () => {
    // rainbow-button is in the registry but not in the (trimmed) llms.txt: it is left out and recorded
    const magic = first(await ext.externalSearch({ query: "rainbow button", providers: ["magicui"] }), "magicui");
    expect(magic.status).toBe("ok");
    expect(magic.results).toEqual([]);
    const onDisk = await inR2("magicui");
    expect(onDisk.excluded).toEqual(["rainbow-button"]);
    expect(onDisk.items.map((i: { id: string }) => i.id)).not.toContain("rainbow-button");

    // the list can't be read on a later sync: the confirmed copy stays, marked stale
    clock += 25 * 60 * 60 * 1000;
    offline.add("https://magicui.design/llms.txt");
    const stale = first(await ext.externalSearch({ query: "marquee", providers: ["magicui"] }), "magicui");
    expect(stale.status).toBe("stale");
    expect(stale.message).toMatch(/Couldn't confirm which Magic UI components are free/);
    expect(stale.results[0].title).toBe("Marquee");

    // no confirmed copy at all: nothing is shown as free
    ext.resetCatalogMemory();
    await clearR2();
    clock += 2 * 60 * 1000;
    const none = first(await ext.externalSearch({ query: "marquee", providers: ["magicui"] }), "magicui");
    expect(none).toMatchObject({ status: "unavailable", results: [] });

    // a list that names no components counts as unconfirmed too
    offline = new Set();
    overrides["https://magicui.design/llms.txt"] = "# Magic UI\n\nNothing listed here.";
    ext.resetCatalogMemory();
    clock += 2 * 60 * 1000;
    const empty = first(await ext.externalSearch({ query: "marquee", providers: ["magicui"] }), "magicui");
    expect(empty).toMatchObject({ status: "unavailable" });
    expect(empty.message).toMatch(/names no components/);
  });
});

describe("hybrid search: result consistency", () => {
  it("only treats a page as the results of the query it answers", async () => {
    const { externalPageFor } = await import("../src/types");
    const page = { query: "marquee", providers: [], linkOuts: [] };
    expect(externalPageFor(page, "marquee")).toBe(page);
    expect(externalPageFor(page, "  marquee ")).toBe(page);
    // the previous query's page, still at hand while the new one loads, is not the new query's results
    expect(externalPageFor(page, "marquee text")).toBeNull();
    expect(externalPageFor(undefined, "marquee")).toBeNull();
  });
});
