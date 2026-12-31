// The owner's passkey (A4). Every question is made for one action on one thing and is used once, so an answer given for
// "publish this" can't block somebody, and an open session without the passkey can do neither.
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { Hono } from "hono";
import { z } from "zod";
import { MINUTE, Refused, same, type Env } from "./env";
import { needOwner, type Ctx, type Session } from "./sessions";

export const ACTIONS = ["unlock", "publish", "withdraw", "restore", "block", "unblock"] as const;
export type Action = (typeof ACTIONS)[number];

interface Key {
  id: string;
  public_key: string;
  counter: number;
  transports: string;
}

const site = (env: Env) => {
  const u = new URL(env.SITE_URL);
  return { rpID: u.hostname, origin: u.origin };
};
const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const text = (b: Uint8Array) => btoa(String.fromCharCode(...b));

const keysOf = async (env: Env, userId: string) =>
  (await env.DB.prepare("SELECT * FROM passkeys WHERE user_id = ?").bind(userId).all<Key>()).results;

const keep = (env: Env, s: Session, challenge: string, action: string, target: string) =>
  env.DB.prepare("INSERT INTO challenges (challenge, session, action, target, expires_at) VALUES (?, ?, ?, ?, ?)")
    .bind(challenge, s.hash, action, target, Date.now() + 3 * MINUTE)
    .run();

/** Takes the question away whatever the answer is, so it can't be tried twice. */
async function takeChallenge(env: Env, s: Session, answer: unknown, action: string, target: string) {
  let challenge = "";
  try {
    const data = (answer as { response: { clientDataJSON: string } }).response.clientDataJSON;
    challenge = (JSON.parse(atob(data.replaceAll("-", "+").replaceAll("_", "/"))) as { challenge: string }).challenge;
  } catch {
    // not an answer from a passkey
  }
  const row = await env.DB.prepare(
    "DELETE FROM challenges WHERE challenge = ? RETURNING session, action, target, expires_at",
  )
    .bind(challenge)
    .first<{ session: string; action: string; target: string; expires_at: number }>();
  if (!row || row.session !== s.hash || row.action !== action || row.target !== target || row.expires_at < Date.now())
    throw new Refused(403, "Your passkey is needed for this.", { code: "passkey" });
  return challenge;
}

/** The answer in `body.passkey` was given for this action on this thing, now, by one of the owner's passkeys. */
export async function needPasskey(c: Ctx, s: Session, answer: unknown, action: Action, target: string) {
  const challenge = await takeChallenge(c.env, s, answer, action, target);
  const res = answer as AuthenticationResponseJSON;
  const key = (await keysOf(c.env, s.user.id)).find((k) => k.id === res.id);
  if (!key) throw new Refused(403, "This passkey isn't one of yours here.", { code: "passkey" });
  const { rpID, origin } = site(c.env);
  const { verified, authenticationInfo } = await verifyAuthenticationResponse({
    response: res,
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
    credential: { id: key.id, publicKey: bytes(key.public_key), counter: key.counter },
  }).catch(() => ({ verified: false, authenticationInfo: null }));
  if (!verified || !authenticationInfo) throw new Refused(403, "The passkey didn't match.", { code: "passkey" });
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE passkeys SET counter = ? WHERE id = ?").bind(authenticationInfo.newCounter, key.id),
    c.env.DB.prepare("UPDATE sessions SET unlocked_at = ? WHERE hash = ?").bind(Date.now(), s.hash),
  ]);
}

export const passkey = new Hono<{ Bindings: Env }>();

passkey.post("/ask", async (c) => {
  const s = await needOwner(c);
  const { action, target } = z
    .object({ action: z.enum(ACTIONS), target: z.string().max(100).default("") })
    .parse(await c.req.json());
  if (action !== "unlock" && !s.unlocked) throw new Refused(403, "Use your passkey first.", { code: "passkey" });
  const keys = await keysOf(c.env, s.user.id);
  if (!keys.length) throw new Refused(403, "Add a passkey first.", { code: "passkey" });
  const options = await generateAuthenticationOptions({
    rpID: site(c.env).rpID,
    userVerification: "required",
    allowCredentials: keys.map((k) => ({
      id: k.id,
      transports: JSON.parse(k.transports) as AuthenticatorTransport[],
    })),
  });
  await keep(c.env, s, options.challenge, action, target);
  return c.json(options);
});

passkey.post("/unlock", async (c) => {
  const s = await needOwner(c);
  await needPasskey(c, s, ((await c.req.json()) as { passkey: unknown }).passkey, "unlock", "");
  return c.json({ ok: true });
});

// ---- adding one --------------------------------------------------------------------------------------------------------------

/** The code from the server's settings, and one of the passkeys there already are. */
async function mayAdd(c: Ctx, s: Session, code: string) {
  if (!(await same(code.trim(), c.env.OWNER_SETUP_CODE ?? "")))
    throw new Refused(403, "That isn't the code from the server's settings.");
  if (!s.unlocked && (await keysOf(c.env, s.user.id)).length)
    throw new Refused(403, "Use the passkey you have first.", { code: "passkey" });
}

passkey.post("/add/ask", async (c) => {
  const s = await needOwner(c);
  const { code } = z.object({ code: z.string().max(200) }).parse(await c.req.json());
  await mayAdd(c, s, code);
  const { rpID } = site(c.env);
  const options = await generateRegistrationOptions({
    rpName: "PIVOT library",
    rpID,
    userName: s.user.email || s.user.name,
    userDisplayName: s.user.name,
    attestationType: "none",
    excludeCredentials: (await keysOf(c.env, s.user.id)).map((k) => ({ id: k.id })),
    authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
  });
  await keep(c.env, s, options.challenge, "add", "");
  return c.json(options);
});

passkey.post("/add", async (c) => {
  const s = await needOwner(c);
  const { code, passkey: answer } = z
    .object({ code: z.string().max(200), passkey: z.unknown() })
    .parse(await c.req.json());
  await mayAdd(c, s, code);
  const challenge = await takeChallenge(c.env, s, answer, "add", "");
  const { rpID, origin } = site(c.env);
  const { verified, registrationInfo } = await verifyRegistrationResponse({
    response: answer as RegistrationResponseJSON,
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
  }).catch(() => ({ verified: false, registrationInfo: undefined }));
  if (!verified || !registrationInfo) throw new Refused(400, "The passkey couldn't be added. Try again.");
  const { credential } = registrationInfo;
  await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO passkeys (id, user_id, public_key, counter, transports, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).bind(
      credential.id,
      s.user.id,
      text(credential.publicKey),
      credential.counter,
      JSON.stringify(credential.transports ?? []),
      Date.now(),
    ),
    c.env.DB.prepare("UPDATE sessions SET unlocked_at = ? WHERE hash = ?").bind(Date.now(), s.hash),
  ]);
  return c.json({ ok: true });
});
