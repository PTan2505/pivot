import { afterAll, beforeAll, expect, test } from "vitest";
import type { Card, Taken } from "../shared/api";
import { owner, published, SITE, startSite, type Owner, type Site } from "./site";

let site: Site;
let o: Owner;
beforeAll(async () => {
  site = await startSite();
  o = await owner(site);
  await published(site, o);
  await published(site, o, { name: "Nook" });
});
afterAll(() => site.stop());

const copy = (b: Owner["b"], item: string, way: string) =>
  b.post<Taken & { again?: number }>("/api/copy", { item, way });
const total = async (slug: string) =>
  (await site.browser().json<{ items: Card[] }>("/api/items")).body.items.find((i) => i.slug === slug)!.copies;
/** Moves a person's copies back in time, as if they had been made earlier. */
const earlier = (minutes: number) => site.run("UPDATE copies SET at = at - ?", minutes * 60_000);

test("signed out, nothing holds code, a prompt or a command (check 1)", async () => {
  const v = site.browser();
  for (const url of [
    "/",
    "/d/clearwater-crm",
    "/claude",
    "/signin",
    "/api/items",
    "/api/items/clearwater-crm",
    "/api/me",
  ]) {
    const res = await v.go(url);
    const text = await res.text();
    expect(res.status, url).toBe(200);
    expect(text, url).not.toMatch(/SECRET|FILES_LINK|pivot-take|\/get\//);
  }
  const { status, body } = await copy(v, "clearwater-crm", "prompt");
  expect([status, body.code]).toEqual([401, "signin"]);
  expect(JSON.stringify(body)).not.toContain("SECRET");
});

test("signing in keeps no password, comes back to the same design and refuses other sites", async () => {
  const b = site.browser();
  expect(await b.signIn("maya", "/d/clearwater-crm")).toBe("/d/clearwater-crm");
  for (const next of ["https://evil.example/", "//evil.example", "/\\evil.example"])
    expect(await site.browser().signIn("maya", next)).toBe("/");
  // an answer to a sign-in this browser never started
  const other = site.browser();
  const res = await other.go("/auth/github/callback?state=x&code=stand-in:owner");
  expect(res.headers.get("location")).toContain("/signin?");
  expect((await other.json<{ me: unknown }>("/api/me")).body.me).toBeNull();
});

test("a prompt carries a personal link to exactly the sealed files, and the count follows (checks 6, 7)", async () => {
  const [maya, tomas] = [site.browser(), site.browser()];
  await maya.signIn("maya");
  await tomas.signIn("tomas");
  const before = await total("clearwater-crm");
  const { body } = await copy(maya, "clearwater-crm", "prompt");
  expect(body.text).toContain("SECRET-PROMPT-WORDS");
  expect(body.text).not.toContain("{{");
  const link = body.text!.match(/http:\/\/localhost:4600\/get\/[\w-]{43}/)![0];
  const zip = await site.browser().go(link);
  expect(zip.headers.get("content-type")).toBe("application/zip");
  const { createHash } = await import("node:crypto");
  expect(body.text).toContain(
    createHash("sha256")
      .update(Buffer.from(await zip.arrayBuffer()))
      .digest("hex"),
  );

  // the same press within a minute gives the prompt again and adds nothing
  expect((await copy(maya, "clearwater-crm", "prompt")).body.counted).toBe(false);
  expect(await total("clearwater-crm")).toBe(before + 1);
  for (const b of [maya, tomas]) for (const way of ["prompt", "command", "zip"]) await copy(b, "clearwater-crm", way);
  await earlier(2);
  for (const b of [maya, tomas]) for (const way of ["prompt", "zip"]) await copy(b, "clearwater-crm", way);
  expect(await total("clearwater-crm")).toBe(before + 10);
  const [{ people }] = await site.all<{ people: number }>("SELECT count(DISTINCT user_id) AS people FROM copies");
  expect(people).toBe(2);
});

test("two presses at the same moment count once", async () => {
  const b = site.browser();
  await b.signIn("maya");
  await earlier(120);
  const before = await total("nook");
  const all = await Promise.all(Array.from({ length: 6 }, () => copy(b, "nook", "prompt")));
  expect(all.map((x) => x.status)).toEqual(Array(6).fill(200));
  expect(all.filter((x) => x.body.counted)).toHaveLength(1);
  expect(await total("nook")).toBe(before + 1);
});

test("the 31st copy in an hour is refused, and says when it works again (check 6)", async () => {
  const b = site.browser();
  await b.signIn("tomas");
  await earlier(120);
  for (let i = 0; i < 15; i++) {
    for (const way of ["prompt", "zip"]) expect((await copy(b, "clearwater-crm", way)).body.counted).toBe(true);
    await earlier(1.1);
  }
  const { status, body } = await copy(b, "nook", "prompt");
  expect([status, body.code]).toEqual([429, "limit"]);
  expect(body.again! - Date.now()).toBeGreaterThan(40 * 60_000);
  await earlier(60);
  expect((await copy(b, "nook", "prompt")).status).toBe(200);
});

test("a command names the link and its sha256; code is for components only", async () => {
  const c = await published(site, o, {
    name: "Stock table",
    fields: { kind: "Component" },
    code: "// table.tsx\nSECRET-CODE",
  });
  const b = site.browser();
  await b.signIn("maya");
  await earlier(120);
  expect((await copy(b, c.slug, "command")).body.text).toMatch(
    /^npx --yes pivot-take http:\/\/localhost:4600\/get\/[\w-]{43}#[0-9a-f]{64}$/,
  );
  expect((await copy(b, c.slug, "code")).body.text).toContain("SECRET-CODE");
  expect((await copy(b, "nook", "code")).status).toBe(400);
});

test("a link stops after an hour, when its person is blocked, and when the design is withdrawn (check 7)", async () => {
  const b = site.browser();
  await b.signIn("maya");
  const link = async (item = "nook") => {
    await earlier(120);
    return (await copy(b, item, "zip")).body.url!;
  };
  const works = async (l: string) => (await site.browser().go(l)).status;
  const [{ id }] = await site.all<{ id: string }>("SELECT id FROM users WHERE provider_id = 'maya'");

  const old = await link();
  expect(await works(old)).toBe(200);
  await site.run("UPDATE links SET expires_at = expires_at - 3600001");
  expect(await works(old)).toBe(410);

  const blocked = await link();
  await o.b.post(`/api/admin/people/${id}/block`, { passkey: await o.passkey("block", id) });
  expect(await works(blocked)).toBe(410);
  expect((await copy(b, "nook", "prompt")).body.code).toBe("blocked");
  await o.b.post(`/api/admin/people/${id}/unblock`, { passkey: await o.passkey("unblock", id) });

  const gone = await link();
  await o.b.post("/api/admin/items/nook/withdraw", { passkey: await o.passkey("withdraw", "nook") });
  expect(await works(gone)).toBe(410);
  expect((await copy(b, "nook", "prompt")).body.code).toBe("gone");
  expect((await b.go("/d/nook")).status).toBe(410);
  // back in the library, the link that was stopped stays stopped
  await o.b.post("/api/admin/items/nook/restore", { passkey: await o.passkey("restore", "nook") });
  expect(await works(gone)).toBe(410);
  expect((await copy(b, "nook", "prompt")).status).toBe(200);
});

test("deleting an account leaves nothing of the person, and the counts stay (check 10)", async () => {
  const b = site.browser();
  await b.signIn("tomas");
  await earlier(120);
  await copy(b, "clearwater-crm", "prompt");
  const [{ id }] = await site.all<{ id: string }>("SELECT id FROM users WHERE provider_id = 'tomas'");
  await o.b.post(`/api/admin/people/${id}/block`, { passkey: await o.passkey("block", id) });
  const before = await total("clearwater-crm");
  expect((await b.json("/api/account", { method: "DELETE" })).status).toBe(200);
  expect(await total("clearwater-crm")).toBe(before);
  const tables = await site.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%' AND name NOT LIKE '_cf%'",
  );
  expect(tables.length).toBeGreaterThan(9);
  for (const { name } of tables) {
    const rows = JSON.stringify(await site.all(`SELECT * FROM ${name}`));
    expect(rows, name).not.toContain(id);
    expect(rows, name).not.toMatch(/tom[aá]s/i);
  }
  expect((await b.json<{ me: unknown }>("/api/me")).body.me).toBeNull();
  // the owner's log says what happened without saying to whom
  const log = (await o.b.json<{ log: { what: string; name: string | null }[] }>("/api/admin/log")).body.log;
  expect(log.find((l) => l.what === "blocked")!.name).toBeNull();
});

test("a request from another site's page changes nothing", async () => {
  const b = site.browser();
  await b.signIn("maya");
  const res = await b.json("/api/account", { method: "DELETE", headers: { origin: "https://evil.example" } });
  expect([res.status, res.body.code]).toEqual([403, "origin"]);
  expect((await b.json<{ me: { name: string } }>("/api/me")).body.me.name).toBe("Maya Lindqvist");
  expect((await site.mf.dispatchFetch("http://pivot.evil.example/", {})).status).toBe(421);
  expect(SITE).toContain("localhost");
});

test("a page asks early for the picture it will show, by the window's width", async () => {
  const s = await startSite();
  try {
    const o = await owner(s);
    const { slug } = await published(s, o);
    await published(s, o, { name: "Core", fields: { kind: "Kit" } });
    const links = async (url: string) =>
      [
        ...(await (await s.browser().go(url)).text()).matchAll(
          /<link rel="preload" as="image" href="([^"]+)"([^>]*)>/g,
        ),
      ].map((m) => m[1].split("/").at(-1) + m[2]);
    expect(await links(`/d/${slug}`)).toEqual([
      'phone.webp media="(max-width: 639.98px)"',
      'desktop.webp media="(min-width: 640px)"',
    ]);
    // the page shows a kit at desktop width everywhere
    expect(await links("/d/core")).toEqual(["desktop.webp"]);
    expect(await links("/")).toEqual(["card.webp", 'card.webp media="(min-width: 640px)"']);
  } finally {
    await s.stop();
  }
});
