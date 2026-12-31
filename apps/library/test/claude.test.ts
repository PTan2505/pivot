import { createHash, randomBytes } from "node:crypto";
import { afterAll, beforeAll, expect, test } from "vitest";
import type { Account } from "../shared/api";
import { owner, published, SITE, startSite, type Browser, type Owner, type Site } from "./site";

let site: Site;
let o: Owner;
beforeAll(async () => {
  site = await startSite();
  o = await owner(site);
  await published(site, o);
  await published(site, o, {
    name: "Night shop",
    fields: { type: "Shop", colour: "Teal", description: "A dark shop." },
  });
});
afterAll(() => site.stop());

const BACK = "http://localhost:53682/callback";

/** Claude Code's part: it finds the sign-in by itself, registers, and trades the answer for a token. */
async function register() {
  const res = await site.mf.dispatchFetch(`${SITE}/oauth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_name: "Claude Code",
      redirect_uris: [BACK],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
  });
  return ((await res.json()) as { client_id: string }).client_id;
}
function question(client: string) {
  const verifier = randomBytes(32).toString("base64url");
  const q = new URLSearchParams({
    response_type: "code",
    client_id: client,
    redirect_uri: BACK,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    state: "s1",
    scope: "library",
    resource: `${SITE}/mcp`,
  });
  return { verifier, url: `/connect?${q}` };
}
const boot = (html: string) =>
  JSON.parse(html.match(/<script type="application\/json" id="boot">(.*?)<\/script>/s)![1]);

async function connect(b: Browser) {
  const client = await register();
  const { verifier, url } = question(client);
  const page = boot(await (await b.go(url)).text());
  const { body } = await b.post<{ redirectTo: string }>("/api/connect", { handle: page.connect.handle, agree: true });
  const back = new URL(body.redirectTo);
  const res = await site.mf.dispatchFetch(`${SITE}/oauth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: back.searchParams.get("code")!,
      redirect_uri: BACK,
      client_id: client,
      code_verifier: verifier,
      resource: `${SITE}/mcp`,
    }).toString(),
  });
  const token = (await res.json()) as { access_token: string; refresh_token: string };
  return { ...token, client, ask: page.connect, back };
}

const call = async (token: string | null, method: string, params: object = {}) => {
  const res = await site.mf.dispatchFetch(`${SITE}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const text = await res.text();
  return {
    status: res.status,
    headers: res.headers,
    text,
    result: text.startsWith("{") ? JSON.parse(text).result : null,
  };
};
const tool = (token: string, name: string, args: object) => call(token, "tools/call", { name, arguments: args });

test("signed out, every call gives the way to sign in and nothing else (check 12)", async () => {
  for (const [method, params] of [
    ["initialize", {}],
    ["tools/list", {}],
    ["tools/call", { name: "find_design", arguments: {} }],
  ] as const) {
    const r = await call(null, method, params);
    expect(r.status).toBe(401);
    expect(r.text).not.toMatch(/Clearwater|find_design/);
    expect(r.headers.get("www-authenticate")).toContain("resource_metadata=");
  }
  const about = r2(await site.mf.dispatchFetch(`${SITE}/.well-known/oauth-protected-resource/mcp`));
  expect(await about).toMatchObject({ resource: `${SITE}/mcp` });
  const how = r2(await site.mf.dispatchFetch(`${SITE}/.well-known/oauth-authorization-server`));
  expect(await how).toMatchObject({ authorization_endpoint: `${SITE}/connect`, token_endpoint: `${SITE}/oauth/token` });
});
const r2 = async (r: { status: number; json: () => Promise<unknown> }) => (expect(r.status).toBe(200), r.json());

test("connecting asks to sign in, then asks the person, and saying no gives nothing", async () => {
  const b = site.browser();
  const { url } = question(await register());
  const to = (await b.go(url)).headers.get("location")!;
  expect(to).toMatch(/^\/signin\?next=/);
  const next = new URL(to, SITE).searchParams.get("next")!;
  expect(await b.signIn("maya", next)).toBe(next);
  const page = boot(await (await b.go(next)).text());
  expect(page.connect).toMatchObject({ client: "Claude Code", loopback: true });
  // another person can't answer this person's question
  const other = site.browser();
  await other.signIn("tomas");
  expect(
    (await other.post("/api/connect", { handle: page.connect.handle, agree: true })).status,
  ).toBeGreaterThanOrEqual(400);
  const { body } = await b.post<{ redirectTo: string }>("/api/connect", { handle: page.connect.handle, agree: false });
  expect(new URL(body.redirectTo).searchParams.get("error")).toBe("access_denied");
  expect(new URL(body.redirectTo).searchParams.get("code")).toBeNull();
});

test("connected, it finds designs with pictures and takes one, counted as Claude Code's", async () => {
  const b = site.browser();
  await b.signIn("maya");
  const { access_token: t, back } = await connect(b);
  expect(back.origin + back.pathname).toBe(BACK);
  expect(back.searchParams.get("state")).toBe("s1");
  const tools = (await call(t, "tools/list")).result.tools as { name: string }[];
  expect(tools.map((x) => x.name)).toEqual(["find_design", "take_design"]);

  const all = (await tool(t, "find_design", {})).result.content as { type: string; text?: string; mimeType?: string }[];
  expect(all.filter((c) => c.type === "image")).toHaveLength(2);
  const shop = (await tool(t, "find_design", { type: "Shop" })).result.content;
  expect(shop[0].text).toMatch(/^1 design/);
  expect(shop[1].text).toContain('"night-shop"');
  expect(JSON.stringify(all)).not.toMatch(/SECRET|\/get\//);
  expect((await tool(t, "find_design", { query: "underwater" })).result.content[0].text).toMatch(/no design like that/);

  // a whole sentence finds the closest and says so
  const near = (await tool(t, "find_design", { query: "a CRM for our cleaning company" })).result.content;
  expect(near[0].text).toMatch(/^No design .* matches all of that/);
  expect(near[1].text).toContain('"clearwater-crm"');

  const got = (await tool(t, "take_design", { name: "clearwater-crm" })).result.content[0].text as string;
  expect(got).toContain("SECRET-PROMPT-WORDS");
  expect((await site.browser().go(got.match(/http\S+\/get\/[\w-]+/)![0])).status).toBe(200);
  expect(await site.all("SELECT way, place FROM copies")).toEqual([{ way: "prompt", place: "claude" }]);
  const mine = (await b.json<Account>("/api/account")).body;
  expect(mine.connections[0]).toMatchObject({ client: "Claude Code" });
  expect(mine.copies[0]).toMatchObject({ slug: "clearwater-crm", place: "claude" });
  expect((await tool(t, "take_design", { name: "nothing" })).result.isError).toBe(true);
});

test("a disconnect or a block stops the next call (check 12)", async () => {
  const b = site.browser();
  await b.signIn("tomas");
  const one = await connect(b);
  const two = await connect(b);
  const { connections } = (await b.json<Account>("/api/account")).body;
  expect(connections).toHaveLength(2);
  expect((await call(one.access_token, "tools/list")).status).toBe(200);
  for (const c of connections.slice(0, 1)) await b.json(`/api/connections/${c.id}`, { method: "DELETE" });
  const after = [await call(one.access_token, "tools/list"), await call(two.access_token, "tools/list")].map(
    (r) => r.status,
  );
  expect(after.sort()).toEqual([200, 401]);
  const left = after[0] === 200 && (await call(one.access_token, "tools/list")).status === 200 ? one : two;
  // the ended one can't be renewed either
  const ended = left === one ? two : one;
  const renew = await site.mf.dispatchFetch(`${SITE}/oauth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: ended.refresh_token,
      client_id: ended.client,
    }).toString(),
  });
  expect(renew.status).toBe(400);

  // somebody else's connection isn't theirs to end
  const maya = site.browser();
  await maya.signIn("maya");
  const [rest] = (await b.json<Account>("/api/account")).body.connections;
  await maya.json(`/api/connections/${rest.id}`, { method: "DELETE" });
  expect((await call(left.access_token, "tools/list")).status).toBe(200);

  const [{ id }] = await site.all<{ id: string }>("SELECT id FROM users WHERE provider_id = 'tomas'");
  await o.b.post(`/api/admin/people/${id}/block`, { passkey: await o.passkey("block", id) });
  const no = await tool(left.access_token, "find_design", {});
  expect(no.status).toBe(403);
  expect(no.text).not.toContain("Clearwater");
});

test("while the library is closed, only the owner's Claude Code gets an answer", async () => {
  const open = site;
  site = await startSite({ OPEN: "" });
  try {
    const me = await owner(site);
    await published(site, me);
    const { access_token } = await connect(me.b);
    expect((await tool(access_token, "find_design", {})).text).toContain("Clearwater CRM");
    // the same connection, now somebody else's: a person let in before the library closed again
    await site.run("UPDATE users SET provider_id = 'someone' WHERE provider_id = 'owner'");
    const no = await tool(access_token, "find_design", {});
    expect(no.status).toBe(403);
    expect(no.text).not.toContain("Clearwater");
    // and nobody else is asked to connect
    const page = boot(await (await site.browser().go("/claude")).text());
    expect(page).toMatchObject({ shut: true, items: [] });
  } finally {
    await site.stop();
    site = open;
  }
});
