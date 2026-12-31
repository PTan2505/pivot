// The designs people see, and their files: pictures and previews in the public bucket, everything else in the private one.
import { Hono } from "hono";
import { PREVIEW_POLICY, type LibraryKind, type LibraryPart } from "@pivot/core/library-fields";
import type { Card, DraftUpload, Fields, ItemDetail } from "../shared/api";
import { isOpen, Refused, type Env } from "./env";
import { sessionOf } from "./sessions";

export interface ItemRow {
  id: string;
  slug: string;
  source: string;
  kind: LibraryKind;
  name: string;
  description: string;
  type: string;
  colour: string;
  styles: string;
  version_id: string | null;
  published_at: number | null;
  updated_at: number;
  withdrawn_at: number | null;
}
export interface VersionRow {
  id: string;
  item_id: string;
  n: number | null;
  status: "draft" | "published";
  fields: string;
  prompt: string;
  report: string;
  manifest: string;
  preview_key: string;
  created_at: number;
  published_at: number | null;
}

export const PUBLIC_PARTS: LibraryPart[] = ["preview.html", "card.webp", "desktop.webp", "tablet.webp", "phone.webp"];
export const partKey = (versionId: string, name: string) => `${versionId}/${name}`;
export const bucketFor = (env: Env, name: string) =>
  (PUBLIC_PARTS as string[]).includes(name) ? env.MEDIA : env.FILES;

type CardRow = ItemRow & { n: number; version_at: number; copies: number };
const toCard = (r: CardRow): Card => ({
  slug: r.slug,
  name: r.name,
  description: r.description,
  kind: r.kind,
  type: r.type,
  colour: r.colour,
  styles: JSON.parse(r.styles) as string[],
  version: r.n,
  updated: new Date(r.version_at).toISOString(),
  copies: r.copies,
  media: r.version_id!,
  ...(r.withdrawn_at && { withdrawn: true }),
});
const CARDS = `SELECT i.*, v.n, v.published_at AS version_at,
  (SELECT count(*) FROM copies c WHERE c.item_id = i.id) AS copies
  FROM items i JOIN versions v ON v.id = i.version_id`;

export async function listCards(env: Env, withdrawn = false): Promise<Card[]> {
  const { results } = await env.DB.prepare(
    `${CARDS} WHERE i.withdrawn_at IS ${withdrawn ? "NOT NULL" : "NULL"} ORDER BY copies DESC, i.name`,
  ).all<CardRow>();
  return results.map(toCard);
}

export const itemBySlug = (env: Env, slug: string) =>
  env.DB.prepare("SELECT * FROM items WHERE slug = ?").bind(slug).first<ItemRow>();
export const versionById = (env: Env, id: string) =>
  env.DB.prepare("SELECT * FROM versions WHERE id = ?").bind(id).first<VersionRow>();

/** A design by its address. One that is withdrawn, or was never published, only the owner sees. */
export async function itemDetail(env: Env, slug: string, owner: boolean): Promise<ItemDetail | null> {
  const row = await env.DB.prepare(`${CARDS} WHERE i.slug = ?`).bind(slug).first<CardRow>();
  if (!row || (row.withdrawn_at && !owner)) return null;
  const v = (await versionById(env, row.version_id!))!;
  const report = JSON.parse(v.report) as DraftUpload["report"];
  const manifest = JSON.parse(v.manifest) as DraftUpload["manifest"];
  return {
    ...toCard(row),
    areas: report.areas,
    files: manifest.files.length,
    swatches: report.swatches,
    madeWith: report.madeWith,
    preview: previewUrl(env, v, !!row.withdrawn_at),
  };
}

/** The preview's address, on its own host. One that isn't public opens with its key only, and so does each while the library is closed. */
export const previewUrl = (env: Env, v: Pick<VersionRow, "id" | "preview_key">, closed: boolean) =>
  `${env.PREVIEW_URL}/${v.id}${closed || !isOpen(env) ? `?key=${v.preview_key}` : ""}`;

export const cardFields = (r: ItemRow): Fields => ({
  name: r.name,
  description: r.description,
  type: r.type,
  colour: r.colour,
  styles: JSON.parse(r.styles) as string[],
});

const isPublic = (env: Env, versionId: string) =>
  env.DB.prepare(
    `SELECT v.preview_key, ?2 AND v.status = 'published' AND i.withdrawn_at IS NULL AS open
     FROM versions v JOIN items i ON i.id = v.item_id WHERE v.id = ?1`,
  )
    .bind(versionId, isOpen(env) ? 1 : 0)
    .first<{ preview_key: string; open: number }>();

const HOUR_CACHE = "public, max-age=3600";
const gone = () => new Refused(404, "There is nothing here.");

export const items = new Hono<{ Bindings: Env }>();

items.get("/api/items", async (c) => c.json({ items: await listCards(c.env) }));

items.get("/api/items/:slug", async (c) => {
  const owner = (await sessionOf(c))?.role === "owner";
  const item = await itemDetail(c.env, c.req.param("slug"), owner);
  if (!item) {
    const row = await itemBySlug(c.env, c.req.param("slug"));
    if (row?.withdrawn_at) throw new Refused(410, `${row.name} was withdrawn.`, { code: "gone" });
    throw new Refused(404, "There is no design with this name.");
  }
  return c.json(item);
});

/** Pictures only; a draft's are for the owner. */
items.get("/media/:version/:name", async (c) => {
  const { version, name } = c.req.param();
  if (!name.endsWith(".webp") || !(PUBLIC_PARTS as string[]).includes(name)) throw gone();
  const v = await isPublic(c.env, version);
  if (!v) throw gone();
  if (!v.open && (await sessionOf(c))?.role !== "owner") throw gone();
  const file = await c.env.MEDIA.get(partKey(version, name));
  if (!file) throw gone();
  return new Response(file.body, {
    headers: {
      "content-type": "image/webp",
      "cache-control": v.open ? HOUR_CACHE : "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
});

/**
 * The preview host: one HTML file per version and nothing else, so what runs there meets no session and no API (S4).
 * It is shut in twice, by the frame it is shown in and by its own policy, which also holds when its address is opened.
 */
export async function servePreview(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const id = url.pathname.match(/^\/([0-9a-f-]{36})$/)?.[1];
  const v = id && (req.method === "GET" || req.method === "HEAD") ? await isPublic(env, id) : null;
  const file =
    v &&
    (v.open || url.searchParams.get("key") === v.preview_key) &&
    (await env.MEDIA.get(partKey(id!, "preview.html")));
  if (!file) return new Response("There is nothing here.", { status: 404, headers: { "content-type": "text/plain" } });
  return new Response(file.body, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": `${PREVIEW_POLICY}; frame-src 'none'; frame-ancestors ${env.SITE_URL}; sandbox allow-scripts`,
      "cache-control": v!.open ? HOUR_CACHE : "private, no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "cross-origin-resource-policy": "cross-origin",
      "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
      "x-robots-tag": "noindex",
    },
  });
}
