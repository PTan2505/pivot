import { afterAll, beforeAll, expect, test } from "vitest";
import type { Boot, DraftDetail, ItemDetail, LogLine, Taken } from "../shared/api";
import { sqlOf } from "../worker/sql";
import { makeDraft, owner, PREVIEWS, publish, published, send, SITE, startSite, type Owner, type Site } from "./site";

/** A library as it is before it opens: nothing says OPEN. */
let site: Site;
let o: Owner;
let slug: string;
beforeAll(async () => {
  site = await startSite({ OPEN: "", OPERATOR: "Someone", CONTACT: "hello@example.com" });
  o = await owner(site);
  ({ slug } = await published(site, o, { name: "Quiet console" }));
});
afterAll(() => site.stop());

const bootOf = async (res: { text(): Promise<string> }) =>
  JSON.parse((await res.text()).match(/id="boot">(.*?)<\/script>/)![1]) as Boot;

test("closed, a visitor gets the same page everywhere, and nothing of a design", async () => {
  const v = site.browser();
  for (const url of ["/", `/d/${slug}`, "/d/none", "/claude", "/numbers", "/nowhere"]) {
    const res = await v.go(url);
    expect(res.status, url).toBe(200);
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
    const html = await res.text();
    expect(html, url).not.toMatch(/quiet/i);
    const boot = await bootOf({ text: async () => html });
    expect(boot).toMatchObject({ shut: true, open: false, items: [], me: null, contact: "hello@example.com" });
    expect(boot.item).toBeUndefined();
  }
  expect(await (await v.go("/robots.txt")).text()).toContain("Disallow: /\n");
  const { body: item } = await o.b.json<ItemDetail>(`/api/items/${slug}`);
  for (const url of ["/api/items", `/api/items/${slug}`, `/media/${item.media}/card.webp`, "/api/account"])
    expect(await v.json(url), url).toMatchObject({ status: 403, body: { code: "closed" } });
  expect((await v.post("/api/copy", { item: slug, way: "prompt" })).status).toBe(403);
});

test("closed, nobody but the owner gets an account", async () => {
  const maya = site.browser();
  expect(await maya.signIn("maya")).toBe("/signin?next=%2F&error=closed");
  expect((await maya.json<{ me: unknown }>("/api/me")).body.me).toBeNull();
  expect(await site.all("SELECT * FROM users WHERE provider_id = 'maya'")).toEqual([]);
});

test("closed, the owner sees and copies everything, and previews open with their key only", async () => {
  const boot = await bootOf(await o.b.go("/"));
  expect(boot).toMatchObject({ open: false, items: [{ slug }] });
  expect(boot.shut).toBeUndefined();
  const { body } = await o.b.json<ItemDetail>(`/api/items/${slug}`);
  expect(body.preview).toContain("?key=");
  expect((await site.browser().go(body.preview)).status).toBe(200);
  expect((await site.browser().go(`${PREVIEWS}/${body.media}`)).status).toBe(404);
  const took = await o.b.post<Taken>("/api/copy", { item: slug, way: "zip" });
  expect((await site.browser().go(took.body.url!)).status).toBe(200);
});

test("closing again stops people who had an account, and their links", async () => {
  await site.run(
    "INSERT INTO users (id, provider, provider_id, name, email, created_at, seen_at) VALUES ('t', 'local', 'tomas', 'T', 'x', 1, 1)",
  );
  const took = await o.b.post<Taken>("/api/copy", { item: slug, way: "zip" });
  await site.run("UPDATE links SET user_id = 't'");
  expect((await site.browser().go(took.body.url!)).status).toBe(410);
  await site.run("UPDATE sessions SET user_id = 't'");
  expect((await o.b.json("/api/items")).status).toBe(403);
  expect((await bootOf(await o.b.go(`/d/${slug}`))).items).toEqual([]);
  await site.run("UPDATE sessions SET user_id = (SELECT id FROM users WHERE provider_id = 'owner')");
});

test("the nightly copy puts everything back, long texts, quotes and accents included (S6)", async () => {
  const long = "it's “Nook” 𝌆 – ế;\n--".repeat(1500);
  const { body } = await send(site, makeDraft({ name: "O'Hara; DROP" }));
  await site.run("UPDATE versions SET prompt = ? WHERE id = ?", long, body.id);
  const files = await site.mf.getR2Bucket("FILES");
  await files.put("backup/2020-01-01.sql", "old");
  const tables = ["users", "passkeys", "items", "versions", "copies", "connections", "log"];
  const read = () => Promise.all(tables.map((t) => site.all(`SELECT * FROM ${t} ORDER BY id`)));
  const before = await read();
  expect(before.map((r) => r.length > 0)).toEqual([true, true, true, true, true, false, true]);

  await (await site.mf.getWorker()).scheduled({ cron: "17 3 * * *" });
  const { objects } = await files.list({ prefix: "backup/" });
  expect(objects.map((x) => x.key)).toEqual([`backup/${new Date().toISOString().slice(0, 10)}.sql`]);
  const sql = await (await files.get(objects[0].key))!.text();
  expect(sql).not.toMatch(/INTO (sessions|links|challenges)/);
  const statements = sql.split(/;\n(?=INSERT|UPDATE|DELETE|$)/).filter((s) => s.trim());
  expect(Math.max(...statements.map((s) => Buffer.byteLength(s)))).toBeLessThan(100_000);

  await site.run("DELETE FROM copies");
  await site.run("UPDATE users SET name = 'Wrong'");
  for (const s of statements) await site.run(s.replace(/^--.*\n/, ""));
  expect(await read()).toEqual(before);
});

test("a long text is never cut inside a character", () => {
  const text = "𝌆".repeat(12_001);
  const back = [...sqlOf("t", [{ id: "a", text }]).matchAll(/\|\| '(.*?)' WHERE/g)].map((m) => m[1]);
  expect(back.join("")).toBe(text);
  for (const p of back) expect(p).not.toMatch(/[\ud800-\udbff]$|^[\udc00-\udfff]/);
});

test("a night without a copy is written where the owner looks", async () => {
  await site.run("ALTER TABLE connections RENAME TO away");
  await (await site.mf.getWorker()).scheduled({ cron: "17 3 * * *" }).catch(() => {});
  await site.run("ALTER TABLE away RENAME TO connections");
  // putting the copy back ended every session; the owner's passkey came back with it
  await o.b.signIn("owner");
  expect((await o.b.post("/api/admin/passkey/unlock", { passkey: await o.passkey("unlock") })).status).toBe(200);
  const { body } = await o.b.json<{ log: LogLine[] }>("/api/admin/log");
  expect(body.log[0]).toMatchObject({ what: "backup-failed", name: "Nightly backup" });
});
