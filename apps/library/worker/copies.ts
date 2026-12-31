// Handing a design out, and counting it (§6). The text of a prompt, a command or code exists for one person at the moment
// they press a button; it is in no page and at no public address.
import { Hono } from "hono";
import { z } from "zod";
import { PROMPT_LINK, PROMPT_SHA } from "@pivot/core/library-fields";
import { WAYS, type DraftUpload, type Place, type Taken, type Way } from "../shared/api";
import { HOUR, MINUTE, randomToken, Refused, sha256, type Env } from "./env";
import { itemBySlug, partKey, versionById, type VersionRow } from "./items";
import { needUser, roleOf, shutTo, type User } from "./sessions";

export const COPIES_AN_HOUR = 30;

/** Writes the copy down, unless it is the same press again within a minute or one too many this hour. In one statement. */
async function count(env: Env, user: User, itemId: string, versionId: string, way: Way, place: Place) {
  const now = Date.now();
  const id = crypto.randomUUID();
  const again = await env.DB.prepare(
    "SELECT id FROM copies WHERE user_id = ? AND item_id = ? AND way = ? AND place = ? AND at > ? ORDER BY at DESC LIMIT 1",
  )
    .bind(user.id, itemId, way, place, now - MINUTE)
    .first<{ id: string }>();
  if (again) return { id: again.id, counted: false };
  const { meta } = await env.DB.prepare(
    `INSERT INTO copies (id, item_id, version_id, user_id, way, place, at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
     WHERE (SELECT count(*) FROM copies WHERE user_id = ?4 AND at > ?8) < ?9
       AND NOT EXISTS (SELECT 1 FROM copies WHERE user_id = ?4 AND item_id = ?2 AND way = ?5 AND place = ?6 AND at > ?10)`,
  )
    .bind(id, itemId, versionId, user.id, way, place, now, now - HOUR, COPIES_AN_HOUR, now - MINUTE)
    .run();
  if (meta.changes) return { id, counted: true };
  const { results } = await env.DB.prepare(
    "SELECT id, at, item_id, way, place FROM copies WHERE user_id = ? AND at > ? ORDER BY at",
  )
    .bind(user.id, now - HOUR)
    .all<{ id: string; at: number; item_id: string; way: string; place: string }>();
  // two presses at the same moment: the other one was written first
  const twin = results.findLast(
    (r) => r.item_id === itemId && r.way === way && r.place === place && r.at > now - MINUTE,
  );
  if (twin) return { id: twin.id, counted: false };
  throw new Refused(429, `That's ${COPIES_AN_HOUR} copies this hour.`, {
    code: "limit",
    again: (results[0]?.at ?? now) + HOUR,
  });
}

const zipSha = (v: VersionRow) =>
  (JSON.parse(v.manifest) as DraftUpload["manifest"]).parts.find((p) => p.name === "files.zip")!.sha256;

async function personalLink(env: Env, userId: string, copyId: string, v: VersionRow): Promise<string> {
  const token = randomToken();
  await env.DB.prepare("INSERT INTO links (hash, copy_id, user_id, version_id, expires_at) VALUES (?, ?, ?, ?, ?)")
    .bind(await sha256(token), copyId, userId, v.id, Date.now() + HOUR)
    .run();
  return `${env.SITE_URL}/get/${token}`;
}

/** One design, one way, for one person: counted, and with a link that is theirs for an hour. */
export async function handOut(env: Env, user: User, slug: string, way: Way, place: Place): Promise<Taken> {
  if (user.blocked_at) throw new Refused(403, "This account can't copy.", { code: "blocked" });
  const item = await itemBySlug(env, slug);
  if (item?.withdrawn_at) throw new Refused(410, `${item.name} was withdrawn.`, { code: "gone" });
  if (!item?.version_id) throw new Refused(404, "There is no design with this name.");
  if (way === "code" && item.kind !== "Component") throw new Refused(400, "Only a component can be copied as code.");
  const v = (await versionById(env, item.version_id))!;
  let code: string | undefined;
  if (way === "code") {
    code = await (await env.FILES.get(partKey(v.id, "code.txt")))?.text();
    if (code === undefined) throw new Refused(404, "Its code isn't here. Use the prompt or the zip.");
  }
  const { id, counted } = await count(env, user, item.id, v.id, way, place);
  if (code !== undefined) return { way, text: code, counted };
  const link = await personalLink(env, user.id, id, v);
  if (way === "zip") return { way, url: link, counted };
  const sha = zipSha(v);
  const text =
    way === "command"
      ? `${env.TAKE_COMMAND} ${link}#${sha}`
      : v.prompt.replaceAll(PROMPT_LINK, () => link).replaceAll(PROMPT_SHA, () => sha);
  return { way, text, counted };
}

export const copies = new Hono<{ Bindings: Env }>();

copies.post("/api/copy", async (c) => {
  const s = await needUser(c);
  const { item, way } = z.object({ item: z.string().max(100), way: z.enum(WAYS) }).parse(await c.req.json());
  return c.json(await handOut(c.env, s.user, item, way, "site"));
});

/** The files, through a personal link. It stops after an hour, and at once when the design is withdrawn or the person blocked. */
copies.get("/get/:token", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT l.version_id, l.copy_id, i.slug, i.withdrawn_at, u.blocked_at, u.provider, u.provider_id FROM links l
     JOIN versions v ON v.id = l.version_id JOIN items i ON i.id = v.item_id JOIN users u ON u.id = l.user_id
     WHERE l.hash = ? AND l.expires_at > ?`,
  )
    .bind(await sha256(c.req.param("token")), Date.now())
    .first<{
      version_id: string;
      copy_id: string;
      slug: string;
      withdrawn_at: number | null;
      blocked_at: number | null;
      provider: string;
      provider_id: string;
    }>();
  if (!row || row.withdrawn_at || row.blocked_at || shutTo(c.env, { role: roleOf(c.env, row) }))
    throw new Refused(410, "This link has stopped. Copy the design again in the library.", { code: "gone" });
  const file = await c.env.FILES.get(partKey(row.version_id, "files.zip"));
  if (!file) throw new Refused(404, "Its files aren't here.");
  await c.env.DB.prepare("UPDATE copies SET used_at = coalesce(used_at, ?) WHERE id = ?")
    .bind(Date.now(), row.copy_id)
    .run();
  return new Response(file.body, {
    headers: {
      "content-type": "application/zip",
      "content-length": String(file.size),
      "content-disposition": `attachment; filename="${row.slug}.zip"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
});
