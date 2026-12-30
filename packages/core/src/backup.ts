import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { getAsset, readAssetBytes, saveAsset } from "./assets";
import { expandHome, paths } from "./config";
import { resolveWriteTarget, WriteTargetError } from "./write-target";
import { writeStore } from "./storage";
import { getDb } from "./db/client";
import { designSystemDigest, mockupDigest } from "./design";
import { mockupHtmlOrNull, storeMockupHtml } from "./mockup-store";
import { normaliseTweaks } from "./mockup-tweaks";
import {
  appSettings,
  assetAnnotations,
  assets,
  collectionItems,
  collections,
  designDecisions,
  designFeedback,
  designMockups,
  designProjectPaths,
  designProjects,
  designRounds,
  designSessions,
  designSnapshots,
  resourceAssets,
  resourceLinks,
  resources,
  resourceSuggestions,
  resourceTags,
  tags,
} from "./db/schema";
import { cleanRepos } from "./design-repos";
import { urlKey } from "./net-guard";

/** A backup's tweaks for a version, checked again; anything that doesn't pass is dropped. */
function restoredTweaks(raw: unknown) {
  try {
    return normaliseTweaks(raw);
  } catch {
    return [];
  }
}

export class BackupError extends Error {}

export const BACKUP_FORMAT = "pivot-backup";
export const BACKUP_VERSION = 1;
const MAX_DATA_BYTES = 200 * 1024 * 1024;
const ASSET_FILE = /^[0-9a-f]{64}\.[a-z0-9]{1,8}$/;
const CAPTURE_SHA = /^[0-9a-f]{64}$/;

type Rows<T extends { $inferSelect: unknown }> = T["$inferSelect"][];

/** Everything a backup holds besides the files. Ids are kept, so links between rows stay valid. */
export interface BackupData {
  resources: Rows<typeof resources>;
  tags: Rows<typeof tags>;
  resourceTags: Rows<typeof resourceTags>;
  collections: Rows<typeof collections>;
  collectionItems: Rows<typeof collectionItems>;
  assets: (Omit<Rows<typeof assets>[number], "storagePath" | "storage"> & { file: string })[];
  resourceAssets: Rows<typeof resourceAssets>;
  links: Rows<typeof resourceLinks>;
  annotations: Rows<typeof assetAnnotations>;
  designSessions: Rows<typeof designSessions>;
  /** Missing in backups made before projects (2026-12-11): their sessions come back Unsorted. */
  designProjects?: Rows<typeof designProjects>;
  designProjectPaths?: Rows<typeof designProjectPaths>;
  designSnapshots: Rows<typeof designSnapshots>;
  designDecisions: Rows<typeof designDecisions>;
  /** Missing in backups made before mockups were stored in PIVOT; `digest` and `interactive` before approval binding. */
  designMockups?: (Omit<
    Rows<typeof designMockups>[number],
    "digest" | "interactive" | "tweaks" | "html" | "htmlKey" | "htmlStorage" | "htmlParts" | "htmlBytes"
  > & {
    /** Always the whole HTML: a version kept in the blob store is rebuilt for the backup (added 2026-12-03). */
    html: string;
    digest?: string;
    interactive?: boolean;
    /** Missing in backups made before tweaks (2026-12-13). */
    tweaks?: unknown;
  })[];
  /** Missing in backups made before mockup feedback (2026-11-20). */
  designRounds?: Rows<typeof designRounds>;
  designFeedback?: Rows<typeof designFeedback>;
  /** The crops live feedback notes keep (files `captures/<sha256>.jpg`), by sha256. */
  designCaptures?: string[];
  suggestions: Rows<typeof resourceSuggestions>;
  settings: Rows<typeof appSettings>;
  /**
   * The default and project skill stacks and the synced skills' labels, in backups made from 2026-12-07 to 2026-12-15.
   * Skill stacks are chosen per session now: a restore ignores them.
   */
  designStacks?: unknown[];
  designSkills?: unknown[];
}

function folderFor(targetDir: string | undefined) {
  const raw = (targetDir ?? paths.exports()).trim();
  if (!raw.startsWith("~") && !path.isAbsolute(raw)) throw new BackupError("Choose an absolute folder path.");
  return path.resolve(expandHome(raw));
}

const extOf = (fileName: string, mime: string) =>
  (path.extname(fileName).slice(1) || mime.split("/")[1]?.split(/[+;]/)[0] || "bin").toLowerCase().slice(0, 8);

/**
 * A full, portable copy of the library: every live reference with its facets, collections, links, notes on
 * screenshots, design sessions and pending suggestions, and the files (named by their sha256). The API token, cookies
 * and passwords are never in it. Trashed items are left out.
 */
export async function createBackup({ targetDir }: { targetDir?: string } = {}) {
  const db = await getDb();
  const live = await db.select().from(resources).where(isNull(resources.deletedAt));
  const ids = live.map((r) => r.id);
  const inIds = <T extends { resourceId: string }>(rows: T[]) => rows.filter((r) => ids.includes(r.resourceId));
  const ra = inIds(await db.select().from(resourceAssets));
  const assetIds = [...new Set(ra.map((r) => r.assetId))];
  const assetRows = assetIds.length ? await db.select().from(assets).where(inArray(assets.id, assetIds)) : [];

  const base = await resolveWriteTarget(targetDir).catch((err) => {
    throw err instanceof WriteTargetError ? new BackupError(err.message) : err;
  });
  const root = path.join(base, `pivot-backup-${new Date().toISOString().replace(/[:.]/g, "-")}`);
  await fs.mkdir(path.join(root, "assets"), { recursive: true });
  const data: BackupData = {
    resources: live,
    tags: await db.select().from(tags),
    resourceTags: inIds(await db.select().from(resourceTags)),
    collections: await db.select().from(collections),
    collectionItems: inIds(await db.select().from(collectionItems)),
    assets: [],
    resourceAssets: ra,
    links: (await db.select().from(resourceLinks)).filter((l) => ids.includes(l.fromId) && ids.includes(l.toId)),
    annotations: inIds(await db.select().from(assetAnnotations)),
    designSessions: await db.select().from(designSessions),
    designProjects: await db.select().from(designProjects),
    designProjectPaths: await db.select().from(designProjectPaths),
    designSnapshots: await db.select().from(designSnapshots),
    designDecisions: await db.select().from(designDecisions),
    designMockups: [],
    designRounds: await db.select().from(designRounds),
    designFeedback: await db.select().from(designFeedback),
    suggestions: inIds(await db.select().from(resourceSuggestions).where(eq(resourceSuggestions.status, "pending"))),
    settings: await db.select().from(appSettings),
  };
  let missing = 0;
  // every version with its whole HTML, so a backup doesn't depend on the blob store's mockup files
  for (const row of await db.select().from(designMockups)) {
    const { htmlKey: _k, htmlStorage: _s, htmlParts: _p, htmlBytes: _b, ...rest } = row;
    const html = await mockupHtmlOrNull(row).catch(() => null);
    if (html === null) {
      missing++;
      continue;
    }
    data.designMockups!.push({ ...rest, html });
  }
  for (const row of assetRows) {
    const bytes = await readAssetBytes(row);
    if (!bytes) {
      missing++;
      continue;
    }
    const file = `${row.sha256}.${extOf(row.fileName, row.mimeType)}`;
    await fs.writeFile(path.join(root, "assets", file), bytes);
    const { storagePath: _p, storage: _s, ...rest } = row;
    data.assets.push({ ...rest, file });
  }
  // the crops of live feedback notes are the owner's data, not a cache: they go with the backup
  const shas = [
    ...new Set(
      (data.designFeedback ?? []).flatMap((f) => (f.pins ?? []).flatMap((p) => (p.capture ? [p.capture.sha256] : []))),
    ),
  ].filter((sha) => CAPTURE_SHA.test(sha));
  if (shas.length) await fs.mkdir(path.join(root, "captures"), { recursive: true });
  data.designCaptures = [];
  for (const sha of shas) {
    const bytes = await writeStore()
      .get(`design-captures/${sha}.jpg`)
      .catch(() => null);
    if (!bytes) {
      missing++;
      continue;
    }
    await fs.writeFile(path.join(root, "captures", `${sha}.jpg`), bytes);
    data.designCaptures.push(sha);
  }
  const counts = {
    resources: data.resources.length,
    collections: data.collections.length,
    assets: data.assets.length,
    links: data.links.length,
    annotations: data.annotations.length,
    designSessions: data.designSessions.length,
    missingFiles: missing,
  };
  await fs.writeFile(path.join(root, "data.json"), JSON.stringify(data));
  await fs.writeFile(
    path.join(root, "manifest.json"),
    JSON.stringify(
      { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: new Date().toISOString(), counts },
      null,
      2,
    ),
  );
  return { path: root, counts };
}

/** Reads and checks a backup folder: the format, the size, and every file name, so nothing outside it is touched. */
async function readBackup(dir: string) {
  const root = folderFor(dir);
  const stat = await fs.lstat(root).catch(() => null);
  if (!stat?.isDirectory()) throw new BackupError("That folder doesn't exist.");
  const manifest = JSON.parse(await fs.readFile(path.join(root, "manifest.json"), "utf8").catch(() => "{}")) as {
    format?: string;
    version?: number;
  };
  if (manifest.format !== BACKUP_FORMAT) throw new BackupError("This folder isn't a PIVOT backup (no manifest).");
  if ((manifest.version ?? 0) > BACKUP_VERSION) {
    throw new BackupError("This backup was made by a newer PIVOT. Update PIVOT, then restore it.");
  }
  const dataStat = await fs.lstat(path.join(root, "data.json")).catch(() => null);
  if (!dataStat?.isFile() || dataStat.size > MAX_DATA_BYTES)
    throw new BackupError("The backup's data file is missing or too big.");
  const data = JSON.parse(await fs.readFile(path.join(root, "data.json"), "utf8")) as BackupData;
  for (const a of data.assets ?? []) {
    if (!ASSET_FILE.test(a.file) || !a.file.startsWith(a.sha256))
      throw new BackupError(`Unsafe file name in the backup: ${a.file}`);
  }
  return { root, data };
}

/** Reads one file of a backup, refusing links and checking its sha256. */
async function backupFile(root: string, a: BackupData["assets"][number]) {
  const file = path.join(root, "assets", a.file);
  if (path.dirname(file) !== path.join(root, "assets")) return null;
  const s = await fs.lstat(file).catch(() => null);
  if (!s?.isFile()) return null;
  const bytes = await fs.readFile(file);
  return crypto.createHash("sha256").update(bytes).digest("hex") === a.sha256 ? bytes : null;
}

export type RestoreChoice = "keep" | "new" | "merge";

export interface RestorePlanItem {
  id: string;
  title: string;
  type: string;
  /** new: not in this library. same_id: this very reference is here. same_url: another reference has its URL. */
  status: "new" | "same_id" | "same_url";
  /** What happens unless you choose otherwise: import new ones, keep what you have for the rest. */
  defaultChoice: RestoreChoice | "import";
}

/** What a restore would do, before anything is written. */
export async function previewRestore(dir: string) {
  const { data } = await readBackup(dir);
  const db = await getDb();
  const ids = data.resources.map((r) => r.id);
  const existing = ids.length
    ? await db.select({ id: resources.id }).from(resources).where(inArray(resources.id, ids))
    : [];
  const here = new Set(existing.map((e) => e.id));
  const live = await db
    .select({ id: resources.id, sourceUrl: resources.sourceUrl, type: resources.type, meta: resources.meta })
    .from(resources)
    .where(isNull(resources.deletedAt));
  const byUrl = new Set(live.filter((r) => r.sourceUrl).map((r) => `${r.type}|${urlKey(r.sourceUrl!)}`));
  const imported = new Set(live.map((r) => (r.meta as Record<string, unknown>)?.importedFrom).filter(Boolean));
  const items: RestorePlanItem[] = data.resources.map((r) => {
    const status =
      here.has(r.id) || imported.has(r.id)
        ? "same_id"
        : r.sourceUrl && byUrl.has(`${r.type}|${urlKey(r.sourceUrl)}`)
          ? "same_url"
          : "new";
    return { id: r.id, title: r.title, type: r.type, status, defaultChoice: status === "new" ? "import" : "keep" };
  });
  return {
    items,
    counts: {
      resources: items.length,
      new: items.filter((i) => i.status === "new").length,
      conflicts: items.filter((i) => i.status !== "new").length,
      assets: data.assets.length,
      collections: data.collections.length,
      designSessions: data.designSessions.length,
    },
  };
}

/**
 * Restores a backup. New references come in with their ids. For one that is already here (same id, or the same URL),
 * the choice is: keep (default; nothing changes), new (a separate copy), or merge (fills only empty fields and adds
 * missing facets, collections, files and notes; never overwrites what you have). Running it twice adds nothing twice.
 */
/**
 * A saved design lists its files by asset id in meta.myDesign.assets; a restore can give a file a new id (one with the
 * same bytes was already here), so those ids, and the ones of its cover and earlier screenshots, follow the restore's
 * map. A file the backup didn't hold is dropped.
 */
function withRestoredAssetIds<R extends { meta?: unknown }>(r: R, assetMap: Map<string, string>): R {
  const meta = r.meta as Record<string, unknown> | null | undefined;
  const design = meta?.myDesign as
    { assets?: { assetId: string }[]; autoCover?: string; earlierShots?: string[] } | undefined;
  if (!design) return r;
  const { assets, autoCover, earlierShots, ...rest } = design;
  const cover = autoCover && assetMap.get(autoCover);
  const restored = {
    ...rest,
    ...(assets
      ? {
          assets: assets.flatMap((a) => {
            const id = assetMap.get(a.assetId);
            return id ? [{ ...a, assetId: id }] : [];
          }),
        }
      : {}),
    ...(cover ? { autoCover: cover } : {}),
    ...(earlierShots ? { earlierShots: earlierShots.flatMap((x) => assetMap.get(x) ?? []) } : {}),
  };
  return { ...r, meta: { ...meta, myDesign: restored } };
}

export async function restoreBackup(
  dir: string,
  { conflicts = "keep", overrides = {} }: { conflicts?: RestoreChoice; overrides?: Record<string, RestoreChoice> } = {},
) {
  const { root, data } = await readBackup(dir);
  const plan = await previewRestore(dir);
  const db = await getDb();
  const summary = { imported: 0, copied: 0, merged: 0, kept: 0, files: 0, skippedFiles: 0 };

  // files first: by sha256, so a file already here is reused
  const assetMap = new Map<string, string>();
  const neededAssets = new Set(data.resourceAssets.map((r) => r.assetId));
  for (const a of data.assets) {
    if (!neededAssets.has(a.id)) continue;
    const [same] = await db.select({ id: assets.id }).from(assets).where(eq(assets.sha256, a.sha256)).limit(1);
    if (same && (await getAsset(same.id))) {
      assetMap.set(a.id, same.id);
      continue;
    }
    const bytes = await backupFile(root, a);
    if (!bytes) {
      summary.skippedFiles++;
      continue;
    }
    const saved = await saveAsset({
      data: bytes,
      fileName: a.fileName,
      mimeType: a.mimeType,
      sourceUrl: a.sourceUrl,
      meta: a.meta,
    });
    if (a.notes) await db.update(assets).set({ notes: a.notes }).where(eq(assets.id, saved.id));
    assetMap.set(a.id, saved.id);
    summary.files++;
  }

  // facets and collections by name/id, so they are shared, not duplicated
  const tagMap = new Map<string, string>();
  for (const t of data.tags) {
    const [hit] = await db
      .select({ id: tags.id })
      .from(tags)
      .where(and(eq(tags.kind, t.kind), eq(tags.name, t.name)))
      .limit(1);
    if (hit) tagMap.set(t.id, hit.id);
    else {
      const [row] = await db
        .insert(tags)
        .values({ kind: t.kind, name: t.name })
        .onConflictDoNothing()
        .returning({ id: tags.id });
      const id =
        row?.id ??
        (
          await db
            .select({ id: tags.id })
            .from(tags)
            .where(and(eq(tags.kind, t.kind), eq(tags.name, t.name)))
            .limit(1)
        )[0]?.id;
      if (id) tagMap.set(t.id, id);
    }
  }
  for (const c of data.collections) {
    await db
      .insert(collections)
      .values({ ...c, createdAt: new Date(c.createdAt), updatedAt: new Date(c.updatedAt) })
      .onConflictDoNothing();
  }

  const resourceMap = new Map<string, string>();
  for (const item of plan.items) {
    const r = withRestoredAssetIds(
      data.resources.find((x) => x.id === item.id)!,
      assetMap,
    );
    const choice = item.status === "new" ? "import" : (overrides[item.id] ?? conflicts);
    if (choice === "keep") {
      summary.kept++;
      continue;
    }
    const fields = {
      type: r.type,
      title: r.title,
      description: r.description,
      sourceUrl: r.sourceUrl,
      notes: r.notes,
      content: r.content,
      coverAssetId: r.coverAssetId ? (assetMap.get(r.coverAssetId) ?? null) : null,
      captureStatus: r.captureStatus,
      captureQuality: r.captureQuality,
      reviewStatus: r.reviewStatus,
      createdAt: new Date(r.createdAt),
      updatedAt: new Date(r.updatedAt),
    };
    if (choice === "import") {
      await db
        .insert(resources)
        .values({ id: r.id, ...fields, meta: r.meta ?? {} })
        .onConflictDoNothing();
      resourceMap.set(r.id, r.id);
      summary.imported++;
    } else if (choice === "new") {
      const [already] = await db
        .select({ id: resources.id })
        .from(resources)
        .where(sql`${resources.meta}->>'importedFrom' = ${r.id}`)
        .limit(1);
      if (already) {
        resourceMap.set(r.id, already.id);
        continue;
      }
      const [row] = await db
        .insert(resources)
        .values({ ...fields, meta: { ...(r.meta ?? {}), importedFrom: r.id } })
        .returning({ id: resources.id });
      resourceMap.set(r.id, row.id);
      summary.copied++;
    } else {
      // merge: into this very reference, or the one with the same URL
      const target =
        item.status === "same_id"
          ? (await db.select().from(resources).where(eq(resources.id, r.id)).limit(1))[0]
          : (await db.select().from(resources).where(isNull(resources.deletedAt))).find(
              (x) => x.type === r.type && x.sourceUrl && r.sourceUrl && urlKey(x.sourceUrl) === urlKey(r.sourceUrl),
            );
      if (!target) continue;
      await db
        .update(resources)
        .set({
          description: target.description || r.description,
          notes: target.notes || r.notes,
          content: target.content || r.content,
          meta: { ...(r.meta ?? {}), ...(target.meta ?? {}) },
          coverAssetId: target.coverAssetId ?? fields.coverAssetId,
        })
        .where(eq(resources.id, target.id));
      resourceMap.set(r.id, target.id);
      summary.merged++;
    }
  }

  // what hangs off the references that came in or were merged
  const mapped = (id: string) => resourceMap.get(id);
  // a design restored as a separate copy, with its shared kit copied too, is built with that copy of the kit
  for (const r of data.resources) {
    const design = (r.meta as { myDesign?: { kit?: string } } | null)?.myDesign;
    const kit = design?.kit && mapped(design.kit);
    const id = mapped(r.id);
    if (!kit || kit === design.kit || !id || id === r.id) continue;
    await db
      .update(resources)
      .set({ meta: sql`jsonb_set(${resources.meta}, '{myDesign,kit}', ${JSON.stringify(kit)}::jsonb)` })
      .where(eq(resources.id, id));
  }
  for (const rt of data.resourceTags) {
    const rid = mapped(rt.resourceId);
    const tid = tagMap.get(rt.tagId);
    if (rid && tid) await db.insert(resourceTags).values({ resourceId: rid, tagId: tid }).onConflictDoNothing();
  }
  for (const ci of data.collectionItems) {
    const rid = mapped(ci.resourceId);
    if (rid) {
      await db
        .insert(collectionItems)
        .values({ ...ci, resourceId: rid, addedAt: new Date(ci.addedAt) })
        .onConflictDoNothing();
    }
  }
  for (const ra of data.resourceAssets) {
    const rid = mapped(ra.resourceId);
    const aid = assetMap.get(ra.assetId);
    if (!rid || !aid) continue;
    // merged references keep their own Latest and Original: what the backup adds comes in as attachments
    const merged = rid !== ra.resourceId || plan.items.find((i) => i.id === ra.resourceId)?.status !== "new";
    const role = merged && ra.role !== "attachment" && ra.role !== "state" ? "attachment" : ra.role;
    await db
      .insert(resourceAssets)
      .values({ resourceId: rid, assetId: aid, role, position: ra.position })
      .onConflictDoNothing();
  }
  for (const l of data.links) {
    const from = mapped(l.fromId);
    const to = mapped(l.toId) ?? l.toId;
    const toExists = (await db.select({ id: resources.id }).from(resources).where(eq(resources.id, to)).limit(1))
      .length;
    if (from && toExists && from !== to) {
      await db
        .insert(resourceLinks)
        .values({ ...l, id: crypto.randomUUID(), fromId: from, toId: to, createdAt: new Date(l.createdAt) })
        .onConflictDoNothing();
    }
  }
  for (const a of data.annotations) {
    const rid = mapped(a.resourceId);
    const aid = assetMap.get(a.assetId);
    if (rid && aid) {
      await db
        .insert(assetAnnotations)
        .values({ ...a, resourceId: rid, assetId: aid, createdAt: new Date(a.createdAt) })
        .onConflictDoNothing();
    }
  }
  for (const s of data.suggestions) {
    const rid = mapped(s.resourceId);
    if (rid) {
      await db
        .insert(resourceSuggestions)
        .values({ ...s, resourceId: rid, createdAt: new Date(s.createdAt), decidedAt: null })
        .onConflictDoNothing();
    }
  }
  // projects before their sessions; a folder that already belongs to a project here stays with it
  for (const p of data.designProjects ?? []) {
    await db
      .insert(designProjects)
      .values({ ...p, createdAt: new Date(p.createdAt), updatedAt: new Date(p.updatedAt) })
      .onConflictDoNothing();
  }
  const projectIds = new Set((await db.select({ id: designProjects.id }).from(designProjects)).map((p) => p.id));
  for (const p of data.designProjectPaths ?? []) {
    if (projectIds.has(p.projectId))
      await db
        .insert(designProjectPaths)
        .values({ ...p, createdAt: new Date(p.createdAt) })
        .onConflictDoNothing();
  }
  for (const s of data.designSessions) {
    // A valid reset time is kept as it was. A malformed one, or none for a session that is exploring or abandoned and
    // has approvals (a backup made before resets were recorded), becomes the moment of the restore: those approvals
    // need approving again, rather than counting on missing data.
    const kept = s.approvalResetAt ? new Date(s.approvalResetAt) : null;
    const valid = kept && !Number.isNaN(kept.getTime()) ? kept : null;
    const hasApproval = data.designDecisions.some((d) => d.sessionId === s.id && d.kind === "approval");
    const needsReset =
      !valid && (s.approvalResetAt != null || (["exploring", "abandoned"].includes(s.status) && hasApproval));
    await db
      .insert(designSessions)
      .values({
        ...s,
        // a project the backup doesn't bring (or an older backup) leaves the session Unsorted; repos are checked again
        projectId: s.projectId && projectIds.has(s.projectId) ? s.projectId : null,
        repos: Array.isArray(s.repos) ? cleanRepos(s.repos.slice(0, 12)) : [],
        approvalResetAt: valid ?? (needsReset ? sql`now()` : null),
        createdAt: new Date(s.createdAt),
        updatedAt: new Date(s.updatedAt),
      })
      .onConflictDoNothing();
  }
  for (const s of data.designSnapshots) {
    await db
      .insert(designSnapshots)
      .values({ ...s, createdAt: new Date(s.createdAt) })
      .onConflictDoNothing();
  }
  for (const d of data.designDecisions) {
    await db
      .insert(designDecisions)
      .values({ ...d, createdAt: new Date(d.createdAt) })
      .onConflictDoNothing();
  }
  for (const raw of data.designMockups ?? []) {
    // where a version's files are is never taken from the file: only its HTML, stored again here
    const {
      htmlKey: _k,
      htmlStorage: _s,
      htmlParts: _p,
      htmlBytes: _b,
      ...m
    } = raw as typeof raw & {
      htmlKey?: unknown;
      htmlStorage?: unknown;
      htmlParts?: unknown;
      htmlBytes?: unknown;
    };
    if (typeof m.html !== "string") continue;
    // The digest is recomputed from the HTML, never taken from the file: backups made before it existed have none, and
    // an approval in the backup still names the digest it was given, so a changed version shows as changed.
    const interactive = m.interactive === true;
    const stored = await storeMockupHtml(m.html).catch(() => null);
    await db
      .insert(designMockups)
      .values({
        ...m,
        html: stored ? null : m.html,
        ...(stored ?? {}),
        interactive,
        // checked like a saved round's; a file's tweaks that aren't valid are dropped, the version kept
        tweaks: restoredTweaks(m.tweaks),
        digest: mockupDigest(m.html, interactive),
        createdAt: new Date(m.createdAt),
      })
      .onConflictDoNothing();
  }
  for (const r of data.designRounds ?? []) {
    // like a version's digest, a proposed DESIGN.md change's digest is recomputed, never taken from the file
    const change =
      r.designSystemMarkdown != null
        ? { summary: r.designSystemSummary ?? "", markdown: r.designSystemMarkdown }
        : null;
    await db
      .insert(designRounds)
      .values({
        ...r,
        designSystemDigest: change ? designSystemDigest(change) : null,
        createdAt: new Date(r.createdAt),
      })
      .onConflictDoNothing();
  }
  for (const f of data.designFeedback ?? []) {
    await db
      .insert(designFeedback)
      .values({ ...f, tweaks: Array.isArray(f.tweaks) ? f.tweaks : [], createdAt: new Date(f.createdAt) })
      .onConflictDoNothing();
  }
  // live notes' crops: a file is taken only when its bytes match its name's sha256
  for (const sha of data.designCaptures ?? []) {
    if (!CAPTURE_SHA.test(sha)) continue;
    const file = path.join(root, "captures", `${sha}.jpg`);
    const st = await fs.lstat(file).catch(() => null);
    if (!st?.isFile()) {
      summary.skippedFiles++;
      continue;
    }
    const bytes = await fs.readFile(file);
    if (crypto.createHash("sha256").update(bytes).digest("hex") !== sha) {
      summary.skippedFiles++;
      continue;
    }
    await writeStore().put(`design-captures/${sha}.jpg`, bytes, "image/jpeg");
    summary.files++;
  }
  return summary;
}
