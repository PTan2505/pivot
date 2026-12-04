// Where a design mockup's HTML lives (SPEC §15, added 2026-12-03, docs/mockup-storage-plan.md). A version's HTML is
// kept in the blob store rather than the database: its large base64 `data:` payloads (fonts, images) are stored once
// each by sha256 under `mockup-blobs/`, and the rest, the skeleton, is gzipped under `mockup-html/`. The row keeps
// where each payload goes back. Every reader gets the exact bytes that were saved: a rebuilt version is checked
// against its digest, and a version that doesn't match, or whose files are gone, is never served.

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { paths } from "./config";
import { storeFor, writeStore, type BlobStore, type StorageKind } from "./storage";

export class MockupStoreError extends Error {}

/**
 * A mockup version's content identity: its HTML and whether it runs scripts. An approval stores it, so it names
 * exactly what the owner saw. The migration that added it computes the same value in SQL for older versions.
 */
export function mockupDigest(html: string, interactive = false) {
  return crypto
    .createHash("sha256")
    .update(`pivot-mockup:v1:${interactive ? "interactive" : "static"}:${html}`)
    .digest("hex");
}

/** Payloads shorter than this (in base64 characters) stay in the skeleton: a file each would cost more than it saves. */
export const MOCKUP_BLOB_MIN = 1024;
const BLOB_DIR = "mockup-blobs";
const HTML_DIR = "mockup-html";
const SHA256 = /^[0-9a-f]{64}$/;
// a data: URI with base64 content; the capture is the payload. MIME parameters (`;charset=…`) are allowed.
const DATA_URI = /data:[^,;"'\s<>()]*(?:;[^,;"'\s<>()]*)*;base64,([A-Za-z0-9+/]+={0,2})/gi;

export interface MockupPart {
  /** Where the payload goes back: an offset in the skeleton, counted in UTF-16 code units like a JS string. */
  at: number;
  sha256: string;
}

/** What a row holds for a version kept in the blob store. */
export interface StoredMockupHtml {
  htmlKey: string;
  htmlStorage: StorageKind;
  htmlParts: MockupPart[];
  htmlBytes: number;
}

/** The columns a reader needs: `html` for a version still in the database, the rest for one in the blob store. */
export interface MockupContentRow {
  html: string | null;
  htmlKey: string | null;
  htmlStorage: string | null;
  htmlParts: MockupPart[] | null;
  interactive: boolean;
  digest: string;
}

const sha256Of = (data: Buffer | string) => crypto.createHash("sha256").update(data).digest("hex");
export const mockupBlobKey = (sha256: string) => `${BLOB_DIR}/${sha256}`;

/**
 * Splits HTML into a skeleton and its large payloads. Only a payload that is canonical base64 (decoding and encoding
 * it again gives the same text) is cut out, so putting the blobs back always gives the original bytes.
 */
export function splitMockupHtml(html: string) {
  const parts: MockupPart[] = [];
  const blobs = new Map<string, Buffer>();
  let skeleton = "";
  let last = 0;
  for (const m of html.matchAll(DATA_URI)) {
    const payload = m[1];
    if (payload.length < MOCKUP_BLOB_MIN) continue;
    const bytes = Buffer.from(payload, "base64");
    if (bytes.toString("base64") !== payload) continue;
    const start = m.index + m[0].length - payload.length;
    skeleton += html.slice(last, start);
    const sha256 = sha256Of(bytes);
    parts.push({ at: skeleton.length, sha256 });
    blobs.set(sha256, bytes);
    last = start + payload.length;
  }
  skeleton += html.slice(last);
  return { skeleton, parts, blobs };
}

/** Puts the payloads back into a skeleton. `blob` returns a payload's bytes, or null when it is missing. */
export function joinMockupHtml(skeleton: string, parts: MockupPart[], blob: (sha256: string) => Buffer | null) {
  let out = "";
  let last = 0;
  for (const p of parts) {
    if (!Number.isInteger(p.at) || p.at < last || p.at > skeleton.length || !SHA256.test(p.sha256))
      throw new MockupStoreError("A stored mockup's part list is malformed.");
    const bytes = blob(p.sha256);
    if (!bytes) return null;
    out += skeleton.slice(last, p.at) + bytes.toString("base64");
    last = p.at;
  }
  return out + skeleton.slice(last);
}

/**
 * Stores a version's HTML in the blob store (`writeStore()` unless given) and returns what its row keeps. Files
 * already there are not written again: they are named by their content.
 */
export async function storeMockupHtml(html: string, store: BlobStore = writeStore()): Promise<StoredMockupHtml> {
  const { skeleton, parts, blobs } = splitMockupHtml(html);
  if (joinMockupHtml(skeleton, parts, (sha) => blobs.get(sha) ?? null) !== html)
    throw new MockupStoreError("Splitting the mockup didn't give back the same HTML.");
  for (const [sha, bytes] of blobs) {
    const key = mockupBlobKey(sha);
    if ((await store.size(key)) !== bytes.length) await store.put(key, bytes, "application/octet-stream");
  }
  const htmlKey = `${HTML_DIR}/${sha256Of(skeleton)}.html.gz`;
  if ((await store.size(htmlKey)) === null)
    await store.put(htmlKey, zlib.gzipSync(Buffer.from(skeleton, "utf8"), { level: 9 }), "application/gzip");
  return { htmlKey, htmlStorage: store.kind, htmlParts: parts, htmlBytes: Buffer.byteLength(html) };
}

// ---- reading ---------------------------------------------------------------------------------------------------

// a session's versions share their fonts and images: keep recently read payloads in memory, up to a cap
const BLOB_CACHE_BYTES = 64 * 1024 * 1024;
const blobCache = new Map<string, Buffer>();
let blobCacheBytes = 0;

function rememberBlob(sha: string, bytes: Buffer) {
  if (bytes.length > BLOB_CACHE_BYTES / 4) return;
  while (blobCacheBytes + bytes.length > BLOB_CACHE_BYTES && blobCache.size) {
    const [oldest, b] = blobCache.entries().next().value as [string, Buffer];
    blobCache.delete(oldest);
    blobCacheBytes -= b.length;
  }
  blobCache.set(sha, bytes);
  blobCacheBytes += bytes.length;
}

/**
 * Rebuilds a stored version from its files, without checking it: null when a file is missing. `cache: false` reads
 * every payload from the store (the move script's checks).
 */
export async function readStoredMockupHtml(
  row: Pick<MockupContentRow, "htmlKey" | "htmlStorage" | "htmlParts">,
  { cache = true }: { cache?: boolean } = {},
): Promise<string | null> {
  if (!row.htmlKey || (row.htmlStorage !== "local" && row.htmlStorage !== "r2"))
    throw new MockupStoreError("This mockup isn't in the blob store.");
  const store = storeFor(row.htmlStorage);
  const gz = await store.get(row.htmlKey);
  if (!gz) return null;
  let skeleton: string;
  try {
    skeleton = zlib.gunzipSync(gz).toString("utf8");
  } catch {
    throw new MockupStoreError("A stored mockup's HTML is unreadable.");
  }
  const parts = row.htmlParts ?? [];
  const blobs = new Map<string, Buffer>();
  for (const sha of new Set(parts.map((p) => p.sha256))) {
    if (!SHA256.test(sha)) throw new MockupStoreError("A stored mockup's part list is malformed.");
    let bytes = cache ? blobCache.get(sha) : undefined;
    if (!bytes) {
      bytes = (await store.get(mockupBlobKey(sha))) ?? undefined;
      if (!bytes) return null;
      if (cache) rememberBlob(sha, bytes);
    }
    blobs.set(sha, bytes);
  }
  return joinMockupHtml(skeleton, parts, (sha) => blobs.get(sha) ?? null);
}

// rebuilt versions that matched their digest, kept on disk in the asset cache (pruned after 7 days)
const cacheFile = (digest: string) => path.join(paths.cache(), `mockup-${digest}.html`);

async function cachedHtml(row: MockupContentRow) {
  if (!SHA256.test(row.digest)) return null;
  const html = await fs.readFile(cacheFile(row.digest), "utf8").catch(() => null);
  if (html === null || mockupDigest(html, row.interactive) !== row.digest) return null;
  await fs.utimes(cacheFile(row.digest), new Date(), new Date()).catch(() => {});
  return html;
}

async function keepInCache(row: MockupContentRow, html: string) {
  if (!SHA256.test(row.digest)) return;
  await fs.mkdir(paths.cache(), { recursive: true }).catch(() => {});
  await fs.writeFile(cacheFile(row.digest), html).catch(() => {});
}

/**
 * A version's HTML as it was saved, or null when its stored files are gone. A version still in the database is
 * returned as it is; a stored one is rebuilt and returned even if it no longer matches its digest, so a caller that
 * compares digests (an approval's check) sees the change.
 */
export async function mockupHtmlOrNull(row: MockupContentRow): Promise<string | null> {
  if (row.html !== null) return row.html;
  const cached = await cachedHtml(row);
  if (cached !== null) return cached;
  const html = await readStoredMockupHtml(row);
  if (html !== null && mockupDigest(html, row.interactive) === row.digest) await keepInCache(row, html);
  return html;
}

/**
 * A version's HTML for showing or rendering. A stored version is rebuilt and must match its digest: a mismatch or a
 * missing file throws, so different bytes are never served as the version.
 */
export async function mockupHtml(row: MockupContentRow): Promise<string> {
  const html = await mockupHtmlOrNull(row);
  if (html === null) throw new MockupStoreError("This mockup version's stored files are missing.");
  if (row.html === null && mockupDigest(html, row.interactive) !== row.digest)
    throw new MockupStoreError("This mockup version no longer matches the content it was saved with.");
  return html;
}
