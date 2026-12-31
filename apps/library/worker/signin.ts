// Signing in through GitHub or Google. No password is ever asked for or kept (A2); of the account only its id, name and
// email are read, and the token that read them is thrown away.
import { Hono } from "hono";
import { isLocal, isOpen, MINUTE, pathOnly, randomToken, Refused, type Env } from "./env";
import { dropCookie, openSession, putCookie, readCookie, roleOf, type Ctx } from "./sessions";

interface Person {
  id: string;
  name: string;
  email: string;
}
interface Provider {
  authorize: string;
  token: string;
  scope: string;
  keys: (env: Env) => { id?: string; secret?: string };
  person: (token: string) => Promise<Person>;
}

async function read(url: string, token: string) {
  const res = await fetch(url, {
    headers: { authorization: `Bearer ${token}`, accept: "application/json", "user-agent": "pivot-library" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.json();
}

const PROVIDERS: Record<string, Provider> = {
  github: {
    authorize: "https://github.com/login/oauth/authorize",
    token: "https://github.com/login/oauth/access_token",
    scope: "read:user user:email",
    keys: (e) => ({ id: e.GITHUB_CLIENT_ID, secret: e.GITHUB_CLIENT_SECRET }),
    async person(token) {
      const [me, mails] = (await Promise.all([
        read("https://api.github.com/user", token),
        read("https://api.github.com/user/emails", token),
      ])) as [
        { id: number; login: string; name: string | null },
        { email: string; primary: boolean; verified: boolean }[],
      ];
      const mail = mails.find((m) => m.primary && m.verified) ?? mails.find((m) => m.verified);
      return { id: String(me.id), name: me.name || me.login, email: mail?.email ?? "" };
    },
  },
  google: {
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    scope: "openid email profile",
    keys: (e) => ({ id: e.GOOGLE_CLIENT_ID, secret: e.GOOGLE_CLIENT_SECRET }),
    async person(token) {
      const me = (await read("https://openidconnect.googleapis.com/v1/userinfo", token)) as {
        sub: string;
        name?: string;
        email?: string;
        email_verified?: boolean;
      };
      const email = me.email_verified ? (me.email ?? "") : "";
      return { id: me.sub, name: me.name || email.split("@")[0] || "Someone", email };
    },
  },
};

/** Who can be picked on the page that stands in for GitHub and Google on this computer. */
const STAND_INS: Person[] = [
  { id: "owner", name: "Owner", email: "owner@example.com" },
  { id: "maya", name: "Maya Lindqvist", email: "maya@example.com" },
  { id: "tomas", name: "Tomás Rey", email: "tomas@example.com" },
];

interface Pending {
  state: string;
  verifier: string;
  provider: string;
  next: string;
}

const base64url = (b: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const callback = (env: Env, name: string) => `${env.SITE_URL}/auth/${name}/callback`;
const failed = (c: Ctx, next: string, why: string) =>
  c.redirect(`/signin?${new URLSearchParams({ next, error: why })}`);

async function upsert(env: Env, provider: string, p: Person): Promise<string> {
  const now = Date.now();
  const row = await env.DB.prepare(
    `INSERT INTO users (id, provider, provider_id, name, email, created_at, seen_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
     ON CONFLICT (provider, provider_id) DO UPDATE SET name = ?4, email = ?5, seen_at = ?6 RETURNING id`,
  )
    .bind(crypto.randomUUID(), provider, p.id, p.name.slice(0, 120), p.email.slice(0, 200), now)
    .first<{ id: string }>();
  return row!.id;
}

/** Signs the person in. While the library is closed nobody but the owner gets an account, so nothing of them is kept. */
async function enter(c: Ctx, provider: string, p: Person, next: string) {
  if (!isOpen(c.env) && roleOf(c.env, { provider, provider_id: p.id }) !== "owner") return failed(c, next, "closed");
  await openSession(c, await upsert(c.env, provider, p));
  return c.redirect(next);
}

export const signin = new Hono<{ Bindings: Env }>();

signin.get("/auth/:provider", async (c) => {
  const name = c.req.param("provider");
  const p = PROVIDERS[name];
  if (!p) throw new Refused(404, "There is no such sign-in.");
  const next = pathOnly(c.req.query("next"), c.env.SITE_URL);
  const pending: Pending = { state: randomToken(), verifier: randomToken(), provider: name, next };
  putCookie(c, "signin", btoa(encodeURIComponent(JSON.stringify(pending))), 10 * MINUTE);
  const { id } = p.keys(c.env);
  if (!id) {
    if (!isLocal(c.env)) return failed(c, next, name);
    return c.redirect(`/auth/${name}/stand-in?${new URLSearchParams({ state: pending.state })}`);
  }
  const challenge = base64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pending.verifier)));
  return c.redirect(
    `${p.authorize}?${new URLSearchParams({
      client_id: id,
      redirect_uri: callback(c.env, name),
      response_type: "code",
      scope: p.scope,
      state: pending.state,
      code_challenge: challenge,
      code_challenge_method: "S256",
    })}`,
  );
});

signin.get("/auth/:provider/stand-in", (c) => {
  if (!isLocal(c.env)) throw new Refused(404, "There is no such page.");
  const name = c.req.param("provider") === "google" ? "Google" : "GitHub";
  const to = (id: string) =>
    `/auth/${encodeURIComponent(c.req.param("provider"))}/callback?${new URLSearchParams({ state: c.req.query("state") ?? "", code: `stand-in:${id}` })}`;
  return c.html(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Stand-in for ${name}</title>
<style>body{font:16px/1.5 system-ui;color-scheme:light dark;display:grid;place-content:center;min-height:90vh;margin:16px}a{display:block;padding:12px 16px;margin:8px 0;border:1px solid GrayText;border-radius:12px;color:inherit}p{max-width:36ch}</style>
<main><h1>Stand-in for ${name}</h1><p>This page exists on this computer only. Pick who you are for this test.</p>${STAND_INS.map((p) => `<a href="${to(p.id).replaceAll("&", "&amp;")}">${p.name}</a>`).join("")}</main></html>`,
  );
});

signin.get("/auth/:provider/callback", async (c) => {
  const name = c.req.param("provider");
  const p = PROVIDERS[name];
  let pending: Pending | null = null;
  try {
    pending = JSON.parse(decodeURIComponent(atob(readCookie(c, "signin") ?? ""))) as Pending;
  } catch {
    // no sign-in was started in this browser, or it took longer than ten minutes
  }
  dropCookie(c, "signin");
  const next = pathOnly(pending?.next, c.env.SITE_URL);
  const code = c.req.query("code");
  if (!p || !pending || pending.provider !== name || pending.state !== c.req.query("state"))
    return failed(c, next, "again");
  // they pressed Cancel over there
  if (!code) return failed(c, next, "cancelled");

  const { id, secret } = p.keys(c.env);
  if (!id && isLocal(c.env)) {
    const who = STAND_INS.find((s) => `stand-in:${s.id}` === code);
    if (!who) return failed(c, next, name);
    return enter(c, "local", who, next);
  }
  try {
    const res = await fetch(p.token, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: id ?? "",
        client_secret: secret ?? "",
        code,
        redirect_uri: callback(c.env, name),
        grant_type: "authorization_code",
        code_verifier: pending.verifier,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const { access_token } = (await res.json()) as { access_token?: string };
    if (!access_token) throw new Error(`no token (${res.status})`);
    return await enter(c, name, await p.person(access_token), next);
  } catch (e) {
    console.error(`sign-in with ${name}:`, e instanceof Error ? e.message : e);
    return failed(c, next, name);
  }
});

/** Everything of a person goes; their copies stay counted, without them (A5). */
export async function deleteAccount(env: Env, userId: string) {
  const grants = await env.OAUTH_PROVIDER.listUserGrants(userId);
  await Promise.all(grants.items.map((g) => env.OAUTH_PROVIDER.revokeGrant(g.id, userId)));
  await env.DB.batch([
    // said in full, so it doesn't rest on foreign keys being switched on
    env.DB.prepare("UPDATE copies SET user_id = NULL WHERE user_id = ?").bind(userId),
    env.DB.prepare("UPDATE log SET user_id = NULL WHERE user_id = ?").bind(userId),
    ...["links", "connections", "passkeys", "sessions"].map((t) =>
      env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(userId),
    ),
    env.DB.prepare("DELETE FROM users WHERE id = ?").bind(userId),
  ]);
}

/** What is over: sessions, links and questions nobody can use any more. */
export async function sweepSignins(env: Env, now = Date.now()) {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now),
    env.DB.prepare("DELETE FROM links WHERE expires_at < ?").bind(now),
    env.DB.prepare("DELETE FROM challenges WHERE expires_at < ?").bind(now),
  ]);
}
