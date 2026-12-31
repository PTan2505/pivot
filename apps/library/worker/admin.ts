// The owner's functions (§3, §9). Every request is checked here, whatever the page shows: 403 for anyone but the owner,
// 403 until the owner has shown a passkey in this session, and a passkey again for publish, withdraw, restore and block.
import { Hono } from "hono";
import { z } from "zod";
import type { LibraryManifest, LibraryFields } from "@pivot/core/library-fields";
import type { DraftCard, DraftDetail, LogLine, Numbers, People, Person } from "../shared/api";
import { fieldsShape, promptShape, removeVersion, type StoredReport } from "./drafts";
import { DAY, Refused, type Env } from "./env";
import {
  cardFields,
  itemBySlug,
  listCards,
  partKey,
  previewUrl,
  versionById,
  type ItemRow,
  type VersionRow,
} from "./items";
import { needPasskey, passkey } from "./passkey";
import { needUnlocked, roleOf } from "./sessions";

export const admin = new Hono<{ Bindings: Env }>();
// asking a passkey is for the owner whose session isn't open yet
admin.route("/passkey", passkey);
admin.use(async (c, next) => {
  await needUnlocked(c);
  await next();
});

const log = (
  env: Env,
  what: string,
  of: { item?: string; version?: string; name?: string; user?: string; note?: string },
) =>
  env.DB.prepare(
    "INSERT INTO log (at, what, item_id, version_id, name, user_id, note) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).bind(Date.now(), what, of.item ?? null, of.version ?? null, of.name ?? null, of.user ?? null, of.note ?? null);

// ---- drafts --------------------------------------------------------------------------------------------------------------------

type DraftRow = VersionRow & { slug: string; live: number | null };
const DRAFTS = `SELECT v.*, i.slug, (SELECT n FROM versions l WHERE l.id = i.version_id) AS live
  FROM versions v JOIN items i ON i.id = v.item_id WHERE v.status = 'draft'`;

const draftCard = (v: DraftRow): DraftCard => {
  const f = JSON.parse(v.fields) as LibraryFields;
  const report = JSON.parse(v.report) as StoredReport;
  return {
    id: v.id,
    slug: v.slug,
    kind: f.kind,
    name: f.name,
    description: f.description,
    type: f.type!,
    colour: f.colour!,
    styles: f.styles,
    replaces: v.live,
    errors: report.check?.errors ?? 0,
    createdAt: v.created_at,
  };
};

async function draft(env: Env, id: string): Promise<DraftRow> {
  const v = await env.DB.prepare(`${DRAFTS} AND v.id = ?`).bind(id).first<DraftRow>();
  if (!v) throw new Refused(404, "This draft was published or deleted.", { code: "gone" });
  return v;
}

/** The kit a design was built with, while nobody can copy it yet (G2). */
async function kitMissing(env: Env, report: StoredReport): Promise<string | null> {
  if (!report.kit) return null;
  const kit = await env.DB.prepare(
    "SELECT 1 FROM items WHERE source = ? AND version_id IS NOT NULL AND withdrawn_at IS NULL",
  )
    .bind(report.kit.source)
    .first();
  return kit ? null : report.kit.name;
}

function differences(before: LibraryManifest, after: LibraryManifest): DraftDetail["changed"] {
  const old = new Map(before.files.map((f) => [f.path, f.sha256]));
  const now = new Map(after.files.map((f) => [f.path, f.sha256]));
  return {
    added: [...now.keys()].filter((p) => !old.has(p)),
    changed: [...now].filter(([p, sha]) => old.has(p) && old.get(p) !== sha).map(([p]) => p),
    removed: [...old.keys()].filter((p) => !now.has(p)),
  };
}

admin.get("/drafts", async (c) => {
  const { results } = await c.env.DB.prepare(`${DRAFTS} ORDER BY v.created_at DESC`).all<DraftRow>();
  return c.json({ drafts: results.map(draftCard) });
});

admin.get("/drafts/:id", async (c) => {
  const v = await draft(c.env, c.req.param("id"));
  const item = (await itemBySlug(c.env, v.slug))!;
  const live = item.version_id ? await versionById(c.env, item.version_id) : null;
  const report = JSON.parse(v.report) as StoredReport;
  const detail: DraftDetail = {
    ...draftCard(v),
    prompt: v.prompt,
    preview: previewUrl(c.env, v, true),
    changed:
      live && differences(JSON.parse(live.manifest) as LibraryManifest, JSON.parse(v.manifest) as LibraryManifest),
    waitsFor: await kitMissing(c.env, report),
    report: { steps: report.steps, check: report.check },
  };
  return c.json(detail);
});

admin.patch("/drafts/:id", async (c) => {
  const v = await draft(c.env, c.req.param("id"));
  const next = z
    .object({ fields: fieldsShape, prompt: promptShape })
    .strict()
    .parse(await c.req.json());
  const { kind } = JSON.parse(v.fields) as LibraryFields;
  await c.env.DB.prepare("UPDATE versions SET fields = ?, prompt = ? WHERE id = ? AND status = 'draft'")
    .bind(JSON.stringify({ ...next.fields, kind }), next.prompt, v.id)
    .run();
  return c.json({ ok: true });
});

admin.delete("/drafts/:id", async (c) => {
  const v = await draft(c.env, c.req.param("id"));
  const { name } = draftCard(v);
  await log(c.env, "draft-deleted", { name }).run();
  await removeVersion(c.env, v);
  return c.json({ ok: true });
});

admin.get("/drafts/:id/files", async (c) => {
  const v = await draft(c.env, c.req.param("id"));
  const file = await c.env.FILES.get(partKey(v.id, "files.zip"));
  if (!file) throw new Refused(404, "Its files aren't here.");
  return new Response(file.body, {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${v.slug}.zip"`,
      "cache-control": "private, no-store",
    },
  });
});

/** Appears as a whole or not at all (U1): one batch moves the design to its new version. */
admin.post("/drafts/:id/publish", async (c) => {
  const s = await needUnlocked(c);
  const v = await draft(c.env, c.req.param("id"));
  const said = z
    .object({ mine: z.literal(true), clean: z.literal(true), errors: z.number().int(), passkey: z.unknown() })
    .parse(await c.req.json());
  const report = JSON.parse(v.report) as StoredReport;
  const errors = report.check?.errors ?? 0;
  if (said.errors !== errors) throw new Refused(409, "The draft has errors you haven't accepted.");
  const kit = await kitMissing(c.env, report);
  if (kit) throw new Refused(409, `Publish "${kit}" first: this design is built with it.`);
  await needPasskey(c, s, said.passkey, "publish", v.id);
  const f = JSON.parse(v.fields) as LibraryFields;
  const now = Date.now();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE versions SET status = 'published', published_at = ?1,
       n = 1 + (SELECT coalesce(max(n), 0) FROM versions WHERE item_id = ?2) WHERE id = ?3 AND status = 'draft'`,
    ).bind(now, v.item_id, v.id),
    c.env.DB.prepare(
      `UPDATE items SET version_id = ?1, kind = ?2, name = ?3, description = ?4, type = ?5, colour = ?6, styles = ?7,
       published_at = coalesce(published_at, ?8), updated_at = ?8, withdrawn_at = NULL WHERE id = ?9`,
    ).bind(v.id, f.kind, f.name, f.description, f.type, f.colour, JSON.stringify(f.styles), now, v.item_id),
    log(c.env, "published", {
      item: v.item_id,
      version: v.id,
      name: f.name,
      note: errors ? `With ${errors} accepted ${errors === 1 ? "error" : "errors"}` : undefined,
    }),
  ]);
  return c.json({ slug: v.slug });
});

// ---- published designs ----------------------------------------------------------------------------------------------------------

async function published(env: Env, slug: string): Promise<ItemRow> {
  const item = await itemBySlug(env, slug);
  if (!item?.version_id) throw new Refused(404, "There is no design with this name.");
  return item;
}

admin.get("/withdrawn", async (c) => c.json({ items: await listCards(c.env, true) }));

/** Its words and filters. The files and the prompt stay as they were published. */
admin.patch("/items/:slug", async (c) => {
  const item = await published(c.env, c.req.param("slug"));
  const f = fieldsShape.parse(await c.req.json());
  const was = cardFields(item);
  await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE items SET name = ?, description = ?, type = ?, colour = ?, styles = ?, updated_at = ? WHERE id = ?",
    ).bind(f.name, f.description, f.type, f.colour, JSON.stringify(f.styles), Date.now(), item.id),
    log(c.env, "edited", { item: item.id, name: f.name, note: was.name === f.name ? undefined : `Was "${was.name}"` }),
  ]);
  return c.json({ ok: true });
});

for (const action of ["withdraw", "restore"] as const)
  admin.post(`/items/:slug/${action}`, async (c) => {
    const s = await needUnlocked(c);
    const item = await published(c.env, c.req.param("slug"));
    const out = action === "withdraw";
    if (!!item.withdrawn_at === out)
      throw new Refused(409, out ? "It is already withdrawn." : "It is in the library already.");
    await needPasskey(c, s, ((await c.req.json()) as { passkey: unknown }).passkey, action, item.slug);
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE items SET withdrawn_at = ? WHERE id = ?").bind(out ? Date.now() : null, item.id),
      // links already handed out stop now, and don't come back with the design
      c.env.DB.prepare("DELETE FROM links WHERE version_id IN (SELECT id FROM versions WHERE item_id = ?)").bind(
        item.id,
      ),
      log(c.env, out ? "withdrawn" : "restored", { item: item.id, name: item.name }),
    ]);
    return c.json({ ok: true });
  });

// ---- numbers ------------------------------------------------------------------------------------------------------------------------

const WEEKS = 84;
const DAYS = 14;

admin.get("/numbers", async (c) => {
  // days begin at midnight where the owner is: minutes behind UTC, as the browser says it
  const behind = Math.max(-840, Math.min(840, Number(c.req.query("tz")) || 0)) * 60_000;
  const today = Math.floor((Date.now() - behind) / DAY);
  const start = (days: number) => (today - days + 1) * DAY + behind;
  const [weeks, days] = [start(WEEKS), start(DAYS)];
  const [rows, people, joined, used, gone, items] = await c.env.DB.batch<Record<string, number & string>>([
    c.env.DB.prepare(
      `SELECT i.slug AS item, c.way, ?1 - CAST((c.at - ?2) / ${DAY} AS INTEGER) AS day, count(*) AS n
       FROM copies c JOIN items i ON i.id = c.item_id WHERE c.at >= ?3 GROUP BY 1, 2, 3`,
    ).bind(today, behind, weeks),
    c.env.DB.prepare(
      `SELECT i.slug AS item, count(DISTINCT c.user_id) AS weeks, count(DISTINCT CASE WHEN c.at >= ?2 THEN c.user_id END) AS days
       FROM copies c JOIN items i ON i.id = c.item_id WHERE c.at >= ?1 GROUP BY 1
       UNION ALL SELECT '', count(DISTINCT user_id), count(DISTINCT CASE WHEN at >= ?2 THEN user_id END) FROM copies WHERE at >= ?1`,
    ).bind(weeks, days),
    c.env.DB.prepare(
      "SELECT count(*) AS weeks, count(CASE WHEN created_at >= ?2 THEN 1 END) AS days FROM users WHERE created_at >= ?1",
    ).bind(weeks, days),
    c.env.DB.prepare(
      "SELECT count(*) AS weeks, count(CASE WHEN at >= ?2 THEN 1 END) AS days FROM copies WHERE at >= ?1 AND used_at IS NOT NULL",
    ).bind(weeks, days),
    c.env.DB.prepare(
      "SELECT count(*) AS weeks, count(CASE WHEN at >= ?2 THEN 1 END) AS days FROM copies WHERE at >= ?1 AND user_id IS NULL",
    ).bind(weeks, days),
    c.env.DB.prepare("SELECT slug, name, kind, version_id AS media FROM items WHERE version_id IS NOT NULL"),
  ]);
  return c.json({
    rows: rows.results,
    people: people.results,
    joined: joined.results[0],
    used: used.results[0],
    gone: gone.results[0],
    items: items.results,
  } as unknown as Numbers);
});

// ---- people --------------------------------------------------------------------------------------------------------------------------

const PAGE = 50;

admin.get("/people", async (c) => {
  const q = (c.req.query("q") ?? "").trim().toLowerCase().slice(0, 100);
  const only = c.req.query("blocked") === "1";
  const skip = Math.max(0, Number(c.req.query("skip")) || 0);
  const where = `WHERE (?1 = '' OR instr(lower(u.name || ' ' || u.email), ?1) > 0) AND (?2 = 0 OR u.blocked_at IS NOT NULL)`;
  const [list, found, all] = await c.env.DB.batch<Record<string, number & string>>([
    c.env.DB.prepare(
      `SELECT u.id, u.name, u.email, u.provider, u.provider_id, u.created_at AS joined, u.blocked_at AS blocked,
       (SELECT count(*) FROM copies c WHERE c.user_id = u.id) AS copies,
       (SELECT max(at) FROM copies c WHERE c.user_id = u.id) AS lastCopy
       FROM users u ${where} ORDER BY u.seen_at DESC, u.id LIMIT ${PAGE} OFFSET ?3`,
    ).bind(q, only ? 1 : 0, skip),
    c.env.DB.prepare(`SELECT count(*) AS n FROM users u ${where}`).bind(q, only ? 1 : 0),
    c.env.DB.prepare("SELECT count(*) AS n, count(blocked_at) AS blocked FROM users"),
  ]);
  return c.json({
    people: list.results.map(({ provider_id, ...p }) => ({
      ...(p as unknown as Person),
      blocked: !!p.blocked,
      owner: roleOf(c.env, { provider: p.provider, provider_id }) === "owner",
    })),
    found: found.results[0].n,
    total: all.results[0].n,
    blocked: all.results[0].blocked,
  } satisfies People);
});

for (const action of ["block", "unblock"] as const)
  admin.post(`/people/:id/${action}`, async (c) => {
    const s = await needUnlocked(c);
    const id = c.req.param("id");
    const person = await c.env.DB.prepare("SELECT * FROM users WHERE id = ?")
      .bind(id)
      .first<{ provider: string; provider_id: string }>();
    if (!person) throw new Refused(404, "This account was deleted.");
    if (roleOf(c.env, person) === "owner") throw new Refused(400, "You can't block yourself.");
    await needPasskey(c, s, ((await c.req.json()) as { passkey: unknown }).passkey, action, id);
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE users SET blocked_at = ? WHERE id = ?").bind(action === "block" ? Date.now() : null, id),
      c.env.DB.prepare("DELETE FROM links WHERE user_id = ?").bind(id),
      log(c.env, action === "block" ? "blocked" : "unblocked", { user: id }),
    ]);
    return c.json({ ok: true });
  });

// ---- the log ----------------------------------------------------------------------------------------------------------------------------

admin.get("/log", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT l.id, l.at, l.what, coalesce(l.name, u.name) AS name, l.note,
       CASE WHEN i.version_id IS NOT NULL THEN i.slug END AS slug,
       CASE WHEN v.status = 'draft' THEN v.id END AS draft
     FROM log l LEFT JOIN users u ON u.id = l.user_id LEFT JOIN items i ON i.id = l.item_id
     LEFT JOIN versions v ON v.id = l.version_id ORDER BY l.at DESC, l.id DESC LIMIT 200`,
  ).all<LogLine>();
  return c.json({ log: results });
});
