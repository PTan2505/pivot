// What the owner's PIVOT may do here: send a draft, replace its own draft, and ask how a design stands. The upload key
// opens these three and nothing else (§3).
import { Hono } from "hono";
import { z } from "zod";
import {
  DESCRIPTION_MAX,
  LIBRARY_COLOURS,
  LIBRARY_KINDS,
  LIBRARY_PARTS,
  LIBRARY_STYLES,
  LIBRARY_TYPES,
  sealText,
  type LibraryFields,
  type LibraryManifest,
  type LibraryPart,
} from "@pivot/core/library-fields";
import { DAY, Refused, same, sha256, type Env } from "./env";
import { bucketFor, partKey, type ItemRow, type VersionRow } from "./items";

export const DRAFT_DAYS = 30;
const MAX_PART = 25 * 1024 * 1024;

/** Text from a page: the spaces around it go. */
const typed = (max: number, min = 1) => z.string().trim().min(min).max(max);
/** Text under the seal: taken letter for letter, or the seal no longer fits it. */
const sealedText = (max: number, min = 1) =>
  z
    .string()
    .max(max)
    .refine((s) => s.trim().length >= min, "It is empty or too short.");
const cardShape = (text: typeof typed | typeof sealedText) =>
  z
    .object({
      name: text(100),
      description: text(DESCRIPTION_MAX),
      type: z.enum(LIBRARY_TYPES),
      colour: z.enum(LIBRARY_COLOURS),
      styles: z.array(z.enum(LIBRARY_STYLES)).min(1).max(2),
    })
    .strict();
export const fieldsShape = cardShape(typed);
export const promptShape = typed(20_000, 200);
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const short = z.string().max(300);

/** Every field that may come in, by name. Anything else is refused, not dropped: it would mean PIVOT sent too much (S2). */
const upload = z
  .object({
    source: hash,
    slug: z
      .string()
      .regex(/^[a-z0-9][a-z0-9-]*$/)
      .max(80),
    fields: cardShape(sealedText)
      .extend({ kind: z.enum(LIBRARY_KINDS) })
      .strict(),
    prompt: sealedText(20_000, 200),
    kit: z
      .object({ source: hash, name: sealedText(100) })
      .strict()
      .nullable(),
    report: z
      .object({
        steps: z.array(z.object({ step: short, note: short, ms: z.number().int().min(0) }).strict()).max(20),
        check: z
          .object({
            errors: z.number().int().min(0),
            warnings: z.number().int().min(0),
            open: z.array(z.string().max(1000)).max(50),
          })
          .strict()
          .nullable(),
        areas: z.array(z.string().max(80)).max(60),
        swatches: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).max(6),
        madeWith: z.array(z.string().max(60)).max(12),
      })
      .strict(),
    manifest: z
      .object({
        files: z
          .array(z.object({ path: z.string().min(1).max(300), sha256: hash, bytes: z.number().int().min(0) }).strict())
          .min(1)
          .max(2000),
        parts: z
          .array(
            z
              .object({
                name: z.enum(Object.keys(LIBRARY_PARTS) as [LibraryPart, ...LibraryPart[]]),
                type: z.string().max(60),
                sha256: hash,
                bytes: z.number().int().min(0).max(MAX_PART),
              })
              .strict(),
          )
          .max(12),
        seal: hash,
      })
      .strict(),
  })
  .strict();
export type StoredReport = z.infer<typeof upload>["report"] & { kit: z.infer<typeof upload>["kit"] };

const NEEDED: LibraryPart[] = ["files.zip", "preview.html", "card.webp", "desktop.webp"];

export async function removeVersion(env: Env, v: Pick<VersionRow, "id">) {
  const names = Object.keys(LIBRARY_PARTS);
  await Promise.all(names.map((n) => bucketFor(env, n).delete(partKey(v.id, n))));
  await env.DB.prepare("DELETE FROM versions WHERE id = ? AND status = 'draft'").bind(v.id).run();
  // a design that never got further than a draft leaves no empty row behind
  await env.DB.prepare(
    "DELETE FROM items WHERE version_id IS NULL AND NOT EXISTS (SELECT 1 FROM versions v WHERE v.item_id = items.id)",
  ).run();
}

/** Drafts nobody published in 30 days go, with their files (G5). */
export async function sweepDrafts(env: Env, now = Date.now()) {
  const { results } = await env.DB.prepare("SELECT id FROM versions WHERE status = 'draft' AND created_at < ?")
    .bind(now - DRAFT_DAYS * DAY)
    .all<{ id: string }>();
  for (const v of results) await removeVersion(env, v);
  return results.length;
}

async function freeSlug(env: Env, wanted: string): Promise<string> {
  for (let i = 1; ; i++) {
    const slug = i === 1 ? wanted : `${wanted}-${i}`;
    if (!(await env.DB.prepare("SELECT 1 FROM items WHERE slug = ?").bind(slug).first())) return slug;
  }
}

/** How a design stands here, for the page in PIVOT. */
async function standing(env: Env, source: string) {
  const item = await env.DB.prepare("SELECT * FROM items WHERE source = ?").bind(source).first<ItemRow>();
  if (!item) return { published: null, draft: null, withdrawn: false, url: null };
  const { results } = await env.DB.prepare("SELECT * FROM versions WHERE item_id = ?").bind(item.id).all<VersionRow>();
  const live = results.find((v) => v.id === item.version_id);
  const draft = results.find((v) => v.status === "draft");
  const seal = (v: VersionRow) => (JSON.parse(v.manifest) as LibraryManifest).seal;
  return {
    published: live ? { version: live.n!, at: live.published_at!, seal: seal(live) } : null,
    draft: draft ? { id: draft.id, at: draft.created_at, seal: seal(draft) } : null,
    withdrawn: !!item.withdrawn_at,
    url: live ? `${env.SITE_URL}/d/${item.slug}` : null,
  };
}

export const drafts = new Hono<{ Bindings: Env }>();

drafts.use(async (c, next) => {
  const key = c.req.header("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!(await same(key, c.env.UPLOAD_KEY ?? ""))) throw new Refused(403, "The library doesn't know this upload key.");
  await next();
});

drafts.get("/:source", async (c) => c.json(await standing(c.env, c.req.param("source"))));

drafts.post("/", async (c) => {
  const form = await c.req.formData();
  const d = upload.parse(JSON.parse(String(form.get("draft") ?? "null")));
  const fields = d.fields as LibraryFields;
  if ((await sha256(sealText(d.manifest, fields, d.prompt))) !== d.manifest.seal)
    throw new Refused(400, "The draft isn't what was sealed. Prepare it again.");
  const have = new Set(d.manifest.parts.map((p) => p.name));
  const lacks = NEEDED.filter((n) => !have.has(n));
  if (lacks.length) throw new Refused(400, `The draft lacks ${lacks.join(", ")}.`);

  const bodies = new Map<string, ArrayBuffer>();
  for (const p of d.manifest.parts) {
    const file = form.get(p.name) as unknown as Blob | string | null;
    if (!file || typeof file === "string") throw new Refused(400, `${p.name} didn't arrive.`);
    const data = await file.arrayBuffer();
    if (data.byteLength !== p.bytes || (await sha256(data)) !== p.sha256)
      throw new Refused(400, `${p.name} isn't the file that was sealed.`);
    bodies.set(p.name, data);
  }

  let item = await c.env.DB.prepare("SELECT * FROM items WHERE source = ?").bind(d.source).first<ItemRow>();
  if (item && item.version_id && item.kind !== fields.kind)
    throw new Refused(
      409,
      `It is published as a ${item.kind.toLowerCase()}, and this is a ${fields.kind.toLowerCase()}.`,
    );

  const now = Date.now();
  const id = crypto.randomUUID();
  // files first: a row is only written once everything it names is there
  for (const p of d.manifest.parts)
    await bucketFor(c.env, p.name).put(partKey(id, p.name), bodies.get(p.name)!, {
      httpMetadata: { contentType: LIBRARY_PARTS[p.name] },
    });
  if (!item) {
    item = await c.env.DB.prepare(
      `INSERT INTO items (id, slug, source, kind, name, description, type, colour, styles, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
    )
      .bind(
        crypto.randomUUID(),
        await freeSlug(c.env, d.slug),
        d.source,
        fields.kind,
        fields.name,
        fields.description,
        fields.type,
        fields.colour,
        JSON.stringify(fields.styles),
        now,
      )
      .first<ItemRow>();
  }
  const { results: old } = await c.env.DB.prepare("SELECT id FROM versions WHERE item_id = ? AND status = 'draft'")
    .bind(item!.id)
    .all<{ id: string }>();
  const report: StoredReport = { ...d.report, kit: d.kit };
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO versions (id, item_id, status, fields, prompt, report, manifest, preview_key, created_at)
       VALUES (?, ?, 'draft', ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      item!.id,
      JSON.stringify(fields),
      d.prompt,
      JSON.stringify(report),
      JSON.stringify(d.manifest),
      crypto.randomUUID(),
      now,
    ),
    c.env.DB.prepare("INSERT INTO log (at, what, item_id, version_id, name) VALUES (?, 'draft', ?, ?, ?)").bind(
      now,
      item!.id,
      id,
      fields.name,
    ),
  ]);
  for (const v of old) await removeVersion(c.env, v);
  await sweepDrafts(c.env, now);
  return c.json({ id, url: `${c.env.SITE_URL}/drafts/${id}` }, 201);
});
