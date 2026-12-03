// Moves design mockups saved before 2026-12-03 out of the database and into the blob store (mockup-store.ts,
// docs/mockup-storage-plan.md), one step at a time: a dry run, a copy that keeps the database's HTML, a check, and
// only then clearing the database's HTML. Each step can run again; none deletes a file. `inline` reverses it.

import zlib from "node:zlib";
import { and, asc, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { getDb } from "./db/client";
import { designMockups } from "./db/schema";
import {
  mockupDigest,
  readStoredMockupHtml,
  splitMockupHtml,
  storeMockupHtml,
  type MockupContentRow,
} from "./mockup-store";
import { writeStore, type BlobStore } from "./storage";

export const MOVE_STEPS = ["dry-run", "copy", "verify", "clear", "inline"] as const;
export type MoveStep = (typeof MOVE_STEPS)[number];

export interface MoveReport {
  step: MoveStep;
  /** Versions in all, and where their HTML is when the step starts. */
  versions: number;
  inDatabaseOnly: number;
  inStoreOnly: number;
  inBoth: number;
  /** Versions this step changed (copy, clear, inline) or checked (verify). */
  done: number;
  /** Versions it left alone because something was wrong, with the reason. Nothing is changed for them. */
  failed: { id: string; reason: string }[];
  /** dry-run: the sizes the database's HTML would take in the blob store. */
  estimate?: { htmlBytes: number; skeletonBytes: number; skeletonGzipBytes: number; blobs: number; blobBytes: number };
  /** clear: whether the table was vacuumed to give its space back. */
  vacuumed?: boolean;
}

type Row = MockupContentRow & { id: string };

const COLUMNS = {
  id: designMockups.id,
  html: designMockups.html,
  htmlKey: designMockups.htmlKey,
  htmlStorage: designMockups.htmlStorage,
  htmlParts: designMockups.htmlParts,
  interactive: designMockups.interactive,
  digest: designMockups.digest,
};

/** Every version, a page at a time by id, so a large table never sits in memory at once. */
async function* versions(batch: number): AsyncGenerator<Row> {
  const db = await getDb();
  let after = "";
  for (;;) {
    const rows = await db
      .select(COLUMNS)
      .from(designMockups)
      .where(after ? gt(designMockups.id, after) : undefined)
      .orderBy(asc(designMockups.id))
      .limit(batch);
    for (const r of rows) yield r;
    if (rows.length < batch) return;
    after = rows[rows.length - 1].id;
  }
}

/** Rebuilds a stored version from the store itself (no cache), or says why it can't. */
async function fromStore(r: Row): Promise<{ html: string } | { reason: string }> {
  try {
    const html = await readStoredMockupHtml(r, { cache: false });
    return html === null ? { reason: "its stored files are missing" } : { html };
  } catch (err) {
    return { reason: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Runs one step over every version and reports what it found and did.
 * - `dry-run` writes nothing.
 * - `copy` stores each version held only in the database, reads it back from the store, and records where it is
 *   only if the rebuilt HTML is byte-identical. The database's HTML is kept.
 * - `verify` rebuilds every stored version and compares it with the database's HTML, or with its digest.
 * - `clear` empties the database's HTML of versions that are also stored, each checked again just before, then
 *   vacuums the table (`vacuum: false` skips that).
 * - `inline` writes the HTML back into the database for versions held only in the store.
 */
export async function moveMockups(
  step: MoveStep,
  { batch = 25, vacuum = true, store = writeStore() }: { batch?: number; vacuum?: boolean; store?: BlobStore } = {},
): Promise<MoveReport> {
  const db = await getDb();
  const report: MoveReport = { step, versions: 0, inDatabaseOnly: 0, inStoreOnly: 0, inBoth: 0, done: 0, failed: [] };
  const fail = (id: string, reason: string) => report.failed.push({ id, reason });
  const est = { htmlBytes: 0, skeletonBytes: 0, skeletonGzipBytes: 0, blobs: 0, blobBytes: 0 };
  const seenBlobs = new Set<string>();

  for await (const r of versions(batch)) {
    report.versions++;
    const inDb = r.html !== null;
    const inStore = r.htmlKey !== null;
    if (inDb && inStore) report.inBoth++;
    else if (inDb) report.inDatabaseOnly++;
    else report.inStoreOnly++;

    if (step === "dry-run") {
      if (!inDb || inStore) continue;
      const { skeleton, blobs } = splitMockupHtml(r.html!);
      est.htmlBytes += Buffer.byteLength(r.html!);
      est.skeletonBytes += Buffer.byteLength(skeleton);
      est.skeletonGzipBytes += zlib.gzipSync(Buffer.from(skeleton, "utf8"), { level: 9 }).length;
      for (const [sha, bytes] of blobs) {
        if (seenBlobs.has(sha)) continue;
        seenBlobs.add(sha);
        est.blobs++;
        est.blobBytes += bytes.length;
      }
      continue;
    }

    if (step === "copy") {
      if (!inDb || inStore) continue;
      if (mockupDigest(r.html!, r.interactive) !== r.digest) {
        fail(r.id, "its HTML in the database doesn't match its digest; left as it is");
        continue;
      }
      let stored;
      try {
        stored = await storeMockupHtml(r.html!, store);
      } catch (err) {
        fail(r.id, `storing it failed: ${err instanceof Error ? err.message : err}`);
        continue;
      }
      const back = await fromStore({ ...r, ...stored });
      if ("reason" in back) {
        fail(r.id, `reading it back failed: ${back.reason}`);
        continue;
      }
      if (back.html !== r.html) {
        fail(r.id, "the copy read back from the store differs from the database's HTML");
        continue;
      }
      await db
        .update(designMockups)
        .set(stored)
        .where(and(eq(designMockups.id, r.id), isNull(designMockups.htmlKey)));
      report.done++;
      continue;
    }

    if (step === "verify") {
      if (!inStore) continue;
      const back = await fromStore(r);
      if ("reason" in back) fail(r.id, back.reason);
      else if (inDb && back.html !== r.html) fail(r.id, "the stored copy differs from the database's HTML");
      else if (mockupDigest(back.html, r.interactive) !== r.digest)
        fail(r.id, "the stored copy doesn't match its digest");
      else report.done++;
      continue;
    }

    if (step === "clear") {
      if (!inDb || !inStore) continue;
      const back = await fromStore(r);
      if ("reason" in back) {
        fail(r.id, back.reason);
        continue;
      }
      if (back.html !== r.html || mockupDigest(back.html, r.interactive) !== r.digest) {
        fail(r.id, "the stored copy differs from the database's HTML; kept in the database");
        continue;
      }
      await db
        .update(designMockups)
        .set({ html: null })
        .where(and(eq(designMockups.id, r.id), isNotNull(designMockups.htmlKey)));
      report.done++;
      continue;
    }

    if (step === "inline") {
      if (inDb || !inStore) continue;
      const back = await fromStore(r);
      if ("reason" in back) {
        fail(r.id, back.reason);
        continue;
      }
      if (mockupDigest(back.html, r.interactive) !== r.digest) {
        fail(r.id, "the stored copy doesn't match its digest; not written back");
        continue;
      }
      await db
        .update(designMockups)
        .set({ html: back.html })
        .where(and(eq(designMockups.id, r.id), isNull(designMockups.html)));
      report.done++;
    }
  }

  if (step === "dry-run") report.estimate = est;
  if (step === "clear") {
    report.vacuumed = false;
    if (vacuum && report.done > 0) {
      // gives the emptied space back (outside any transaction); a database that refuses it keeps the space for reuse
      await db
        .execute(sql`VACUUM FULL design_mockups`)
        .then(() => (report.vacuumed = true))
        .catch(() => {});
    }
  }
  return report;
}
