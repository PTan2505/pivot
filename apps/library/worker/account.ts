import { Hono } from "hono";
import type { Account, Connection, MyCopy } from "../shared/api";
import { disconnect } from "./claude";
import { Refused, type Env } from "./env";
import { closeSession, dropCookie, meOf, needUser, sessionOf } from "./sessions";
import { deleteAccount } from "./signin";

export const account = new Hono<{ Bindings: Env }>();

account.get("/api/me", async (c) => c.json({ me: await meOf(c.env, await sessionOf(c)) }));

account.post("/api/signout", async (c) => {
  await closeSession(c);
  return c.json({ ok: true });
});

account.get("/api/account", async (c) => {
  const { user } = await needUser(c);
  const [connections, copies] = await c.env.DB.batch([
    c.env.DB.prepare(
      "SELECT id, client, created_at AS createdAt, used_at AS usedAt FROM connections WHERE user_id = ? ORDER BY created_at DESC",
    ).bind(user.id),
    // the newest copy of each design and way
    c.env.DB.prepare(
      `SELECT i.slug, i.name, i.kind, i.version_id AS media, c.way, c.place, max(c.at) AS at, i.withdrawn_at IS NOT NULL AS withdrawn
       FROM copies c JOIN items i ON i.id = c.item_id WHERE c.user_id = ? GROUP BY i.id, c.way, c.place ORDER BY at DESC LIMIT 100`,
    ).bind(user.id),
  ]);
  return c.json({
    connections: connections.results as Connection[],
    copies: (copies.results as (MyCopy & { withdrawn: unknown })[]).map((x) => ({ ...x, withdrawn: !!x.withdrawn })),
  } satisfies Account);
});

account.delete("/api/connections/:id", async (c) => {
  const { user } = await needUser(c);
  await disconnect(c.env, user.id, c.req.param("id"));
  return c.json({ ok: true });
});

account.delete("/api/account", async (c) => {
  const s = await needUser(c);
  // the owner's account holds the passkeys that run the library
  if (s.role === "owner") throw new Refused(400, "The owner's account can't be deleted here.");
  await deleteAccount(c.env, s.user.id);
  dropCookie(c, "session");
  return c.json({ ok: true });
});
