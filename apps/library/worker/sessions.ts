// Who is asking. A session is a random token in one cookie; the database keeps only its sha256.
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Me, Role } from "../shared/api";
import { DAY, HOUR, isOpen, randomToken, Refused, sha256, type Env } from "./env";

export type Ctx = Context<{ Bindings: Env }>;

export interface User {
  id: string;
  provider: string;
  provider_id: string;
  name: string;
  email: string;
  created_at: number;
  blocked_at: number | null;
}
export interface Session {
  hash: string;
  user: User;
  role: Exclude<Role, "visitor">;
  unlocked: boolean;
}

const KEPT = 30 * DAY;
/** The owner's functions close again this long after the passkey. */
const UNLOCKED_FOR = 12 * HOUR;

const secure = (env: Env) => env.SITE_URL.startsWith("https:");
export const cookieName = (env: Env, name: string) => (secure(env) ? `__Host-${name}` : name);
const cookie = (env: Env) => ({ path: "/", httpOnly: true, secure: secure(env), sameSite: "Lax" as const });

export function putCookie(c: Ctx, name: string, value: string, ms: number) {
  setCookie(c, cookieName(c.env, name), value, { ...cookie(c.env), maxAge: Math.floor(ms / 1000) });
}
export const readCookie = (c: Ctx, name: string) => getCookie(c, cookieName(c.env, name));
export const dropCookie = (c: Ctx, name: string) => deleteCookie(c, cookieName(c.env, name), cookie(c.env));

export const roleOf = (env: Env, u: Pick<User, "provider" | "provider_id">): Session["role"] =>
  env.OWNER && `${u.provider}:${u.provider_id}` === env.OWNER ? "owner" : "user";

/** The library is closed to this person: everyone but the owner, until it opens. */
export const shutTo = (env: Env, s: { role: Role } | null) => !isOpen(env) && s?.role !== "owner";

export async function openSession(c: Ctx, userId: string) {
  const token = randomToken();
  const now = Date.now();
  await c.env.DB.prepare("INSERT INTO sessions (hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256(token), userId, now, now + KEPT)
    .run();
  putCookie(c, "session", token, KEPT);
}

export async function sessionOf(c: Ctx): Promise<Session | null> {
  const token = readCookie(c, "session");
  if (!token) return null;
  const hash = await sha256(token);
  const now = Date.now();
  const row = await c.env.DB.prepare(
    `SELECT s.unlocked_at, u.id, u.provider, u.provider_id, u.name, u.email, u.created_at, u.blocked_at
     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ? AND s.expires_at > ?`,
  )
    .bind(hash, now)
    .first<User & { unlocked_at: number | null }>();
  if (!row) return null;
  const { unlocked_at, ...user } = row;
  const role = roleOf(c.env, user);
  return { hash, user, role, unlocked: role === "owner" && !!unlocked_at && unlocked_at > now - UNLOCKED_FOR };
}

export async function closeSession(c: Ctx) {
  const token = readCookie(c, "session");
  if (token)
    await c.env.DB.prepare("DELETE FROM sessions WHERE hash = ?")
      .bind(await sha256(token))
      .run();
  dropCookie(c, "session");
}

export async function needUser(c: Ctx): Promise<Session> {
  const s = await sessionOf(c);
  if (!s) throw new Refused(401, "Sign in first.", { code: "signin" });
  return s;
}

/** The owner, signed in. Anyone else gets the same 403 whatever they ask for. */
export async function needOwner(c: Ctx): Promise<Session> {
  const s = await sessionOf(c);
  if (s?.role !== "owner") throw new Refused(403, "Only the owner can do this.");
  return s;
}

/** The owner, who has shown a passkey in this session. */
export async function needUnlocked(c: Ctx): Promise<Session> {
  const s = await needOwner(c);
  if (!s.unlocked) throw new Refused(403, "Use your passkey first.", { code: "passkey" });
  return s;
}

export async function meOf(env: Env, s: Session | null): Promise<Me | null> {
  if (!s) return null;
  const me: Me = {
    role: s.role,
    name: s.user.name,
    email: s.user.email,
    provider: s.user.provider,
    blocked: !!s.user.blocked_at,
  };
  if (s.role !== "owner") return me;
  const [keys, drafts] = await env.DB.batch<{ n: number }>([
    env.DB.prepare("SELECT count(*) AS n FROM passkeys WHERE user_id = ?").bind(s.user.id),
    env.DB.prepare("SELECT count(*) AS n FROM versions WHERE status = 'draft'"),
  ]);
  return { ...me, unlocked: s.unlocked, hasPasskey: keys.results[0].n > 0, drafts: drafts.results[0].n };
}
