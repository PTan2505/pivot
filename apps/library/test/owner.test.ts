import { afterAll, beforeAll, expect, test } from "vitest";
import type { Card, DraftDetail, ItemDetail, LogLine, Numbers, People } from "../shared/api";
import {
  formOf,
  makeDraft,
  owner,
  Passkey,
  PREVIEWS,
  publish,
  published,
  send,
  SETUP_CODE,
  SITE,
  startSite,
  UPLOAD_KEY,
  type Owner,
  type Site,
} from "./site";

let site: Site;
let o: Owner;
beforeAll(async () => {
  site = await startSite();
  o = await owner(site);
});
afterAll(() => site.stop());

const list = async () => (await site.browser().json<{ items: Card[] }>("/api/items")).body.items;

test("nobody but the owner gets into the owner's side, whatever they send (check 2)", async () => {
  const { body } = await send(site, makeDraft({ name: "Closed" }));
  const maya = site.browser();
  await maya.signIn("maya");
  const [{ id }] = await site.all<{ id: string }>("SELECT id FROM users WHERE provider_id = 'maya'");
  const asks: [string, string][] = [
    ["GET", "/api/admin/drafts"],
    ["GET", `/api/admin/drafts/${body.id}`],
    ["GET", `/api/admin/drafts/${body.id}/files`],
    ["PATCH", `/api/admin/drafts/${body.id}`],
    ["DELETE", `/api/admin/drafts/${body.id}`],
    ["POST", `/api/admin/drafts/${body.id}/publish`],
    ["GET", "/api/admin/withdrawn"],
    ["PATCH", "/api/admin/items/closed"],
    ["POST", "/api/admin/items/closed/withdraw"],
    ["GET", "/api/admin/numbers"],
    ["GET", "/api/admin/people"],
    ["POST", `/api/admin/people/${id}/unblock`],
    ["GET", "/api/admin/log"],
    ["POST", "/api/admin/passkey/ask"],
    ["POST", "/api/admin/passkey/unlock"],
    ["POST", "/api/admin/passkey/add/ask"],
    ["POST", "/api/admin/passkey/add"],
  ];
  for (const [method, url] of asks) {
    const sent = { method, ...(method === "GET" ? {} : { body: { code: SETUP_CODE, role: "owner" } }) };
    expect((await maya.json(url, sent)).status, `user ${method} ${url}`).toBe(403);
    // the upload key is for drafts only, and a visitor has nothing at all
    const key = { ...sent, headers: { authorization: `Bearer ${UPLOAD_KEY}` } };
    expect([401, 403], `key ${method} ${url}`).toContain((await site.browser().json(url, key)).status);
    expect([401, 403], `visitor ${method} ${url}`).toContain((await site.browser().json(url, sent)).status);
  }
  expect((await maya.json<{ me: { role: string } }>("/api/me")).body.me.role).toBe("user");
  expect((await send(site, makeDraft(), "wrong")).status).toBe(403);
});

test("the owner's open session without the passkey can do nothing (check 3)", async () => {
  await published(site, o, { name: "Kept" });
  const { body } = await send(site, makeDraft({ name: "Waiting" }));
  const thief = site.browser();
  await thief.signIn("owner");
  const [{ id }] = await site.all<{ id: string }>("SELECT id FROM users WHERE provider_id = 'maya'");
  for (const [url, action] of [
    [`/api/admin/drafts/${body.id}/publish`, "publish"],
    ["/api/admin/items/kept/withdraw", "withdraw"],
    [`/api/admin/people/${id}/block`, "block"],
  ]) {
    const r = await thief.post(url, { mine: true, clean: true, errors: 0 });
    expect([r.status, r.body.code], action).toEqual([403, "passkey"]);
  }
  expect((await thief.json("/api/admin/people")).status).toBe(403);
  // a second passkey needs the first one, even with the code
  expect((await thief.post("/api/admin/passkey/add/ask", { code: SETUP_CODE })).body.code).toBe("passkey");
  // a passkey nobody registered
  const ask = await thief.post<{ challenge: string }>("/api/admin/passkey/ask", { action: "unlock" });
  const r = await thief.post("/api/admin/passkey/unlock", { passkey: new Passkey().answer(ask.body.challenge) });
  expect(r.status).toBe(403);
});

test("a passkey's answer is for one action on one thing, once", async () => {
  await published(site, o, { name: "One" });
  await published(site, o, { name: "Two" });
  const answer = await o.passkey("withdraw", "one");
  expect((await o.b.post("/api/admin/items/two/withdraw", { passkey: answer })).status).toBe(403);
  // taken by the wrong try, so it is worth nothing now
  expect((await o.b.post("/api/admin/items/one/withdraw", { passkey: answer })).status).toBe(403);
  const right = await o.passkey("withdraw", "one");
  expect((await o.b.post("/api/admin/items/one/withdraw", { passkey: right })).status).toBe(200);
  await o.b.post("/api/admin/items/one/restore", { passkey: await o.passkey("restore", "one") });
  expect((await o.b.post("/api/admin/items/one/withdraw", { passkey: right })).status).toBe(403);
});

test("a draft is what was sealed: a changed file, prompt or extra field is refused", async () => {
  const d = makeDraft({ name: "Sealed" });
  const swapped = d.parts.map((p): typeof p => (p[0] === "files.zip" ? [p[0], p[1], Buffer.from("other")] : p));
  expect((await send(site, { ...d, parts: swapped })).status).toBe(400);
  expect((await send(site, { ...d, draft: { ...d.draft, prompt: `${d.draft.prompt} more` } })).body.error).toMatch(
    /sealed/,
  );
  const extra = { ...d.draft, report: { ...d.draft.report, warnings: ["/Users/someone/secret"] } };
  expect((await send(site, { ...d, draft: extra as never })).status).toBe(400);
  expect((await list()).some((i) => i.name === "Sealed")).toBe(false);
  expect(formOf(d).get("draft")).toContain("Sealed");
});

test("a draft is seen by the owner alone until it is published, and a new version replaces it whole", async () => {
  const first = makeDraft({ name: "Versions" });
  const { body } = await send(site, first);
  const visitor = site.browser();
  expect((await visitor.go("/d/versions")).status).toBe(404);
  expect((await visitor.go(`/media/${body.id}/card.webp`)).status).toBe(404);
  expect((await o.b.go(`/media/${body.id}/card.webp`)).status).toBe(200);
  const draft = (await o.b.json<DraftDetail>(`/api/admin/drafts/${body.id}`)).body;
  expect(draft).toMatchObject({ replaces: null, changed: null, waitsFor: null, errors: 0 });
  expect((await visitor.go(`${PREVIEWS}/${body.id}`)).status).toBe(404);
  expect((await visitor.go(draft.preview)).status).toBe(200);
  await publish(o, body.id);
  expect((await visitor.json<ItemDetail>("/api/items/versions")).body).toMatchObject({
    version: 1,
    files: 2,
    areas: ["Overview", "Calls"],
  });

  const { body: second } = await send(site, makeDraft({ name: "Versions", body: "export const now = 2;\n" }));
  const next = (await o.b.json<DraftDetail>(`/api/admin/drafts/${second.id}`)).body;
  expect(next.replaces).toBe(1);
  expect(next.changed).toEqual({ added: [], changed: ["src/app.tsx"], removed: [] });
  expect((await visitor.json<ItemDetail>("/api/items/versions")).body.version).toBe(1);
  await publish(o, second.id);
  expect((await visitor.json<ItemDetail>("/api/items/versions")).body).toMatchObject({ version: 2, media: second.id });
});

test("publishing needs both confirmations, the errors accepted, and the kit first", async () => {
  const kit = makeDraft({ name: "Core", fields: { kind: "Kit" } });
  const { body } = await send(
    site,
    makeDraft({ name: "Built on core", errors: 2, kit: { source: kit.draft.source, name: "Core" } }),
  );
  const go = async (more: object) =>
    o.b.post(`/api/admin/drafts/${body.id}/publish`, {
      mine: true,
      clean: true,
      errors: 2,
      passkey: await o.passkey("publish", body.id),
      ...more,
    });
  expect((await go({ mine: false })).status).toBe(400);
  expect((await go({ errors: 0 })).body.error).toMatch(/errors/);
  expect((await go({})).body.error).toMatch(/Core/);
  const sent = await send(site, kit);
  await publish(o, sent.body.id);
  expect((await go({})).status).toBe(200);
  const log = (await o.b.json<{ log: LogLine[] }>("/api/admin/log")).body.log;
  expect(log.find((l) => l.name === "Built on core" && l.what === "published")!.note).toBe("With 2 accepted errors");
});

test("the owner corrects a card's words; the files and the prompt stay", async () => {
  await published(site, o, { name: "Words" });
  const next = {
    name: "Better words",
    description: "Said better.",
    type: "Shop",
    colour: "Teal",
    styles: ["Brutalist"],
  };
  expect((await o.b.json("/api/admin/items/words", { method: "PATCH", body: next })).status).toBe(200);
  expect((await list()).find((i) => i.slug === "words")).toMatchObject(next);
});

test("numbers count copies by day and way, and people once (check 6)", async () => {
  await published(site, o, { name: "Counted" });
  const [m, t] = [site.browser(), site.browser()];
  await m.signIn("maya");
  await t.signIn("tomas");
  for (const b of [m, t]) for (const way of ["prompt", "zip"]) await b.post("/api/copy", { item: "counted", way });
  const n = (await o.b.json<Numbers>("/api/admin/numbers?tz=-420")).body;
  const mine = n.rows.filter((r) => r.item === "counted");
  expect(mine.map((r) => [r.way, r.day, r.n]).sort()).toEqual([
    ["prompt", 0, 2],
    ["zip", 0, 2],
  ]);
  expect(n.people.find((p) => p.item === "counted")).toMatchObject({ weeks: 2, days: 2 });
  const p = (await o.b.json<People>("/api/admin/people?q=MAYA")).body;
  expect(p.people.map((x) => [x.name, x.copies])).toEqual([["Maya Lindqvist", 2]]);
  expect([p.found, p.total]).toEqual([1, 3]);
  // the owner's own row is marked: it can't be blocked, so nothing offers it
  const all = (await o.b.json<People>("/api/admin/people")).body.people;
  expect(all.filter((x) => x.owner).map((x) => x.name)).toEqual(["Owner"]);
  // a deleted account's copies stay in the total, and say so
  expect(n.gone).toEqual({ weeks: 0, days: 0 });
  await site.run("UPDATE copies SET user_id = NULL WHERE user_id = ?", p.people[0].id);
  expect((await o.b.json<Numbers>("/api/admin/numbers")).body.gone.weeks).toBe(2);
  expect((await o.b.json<People>("/api/admin/people?q=100%25")).body.found).toBe(0);
});

test("a preview's own link is shut in: no network, no site, no session (check 11)", async () => {
  await published(site, o, { name: "Shut in" });
  const item = (await site.browser().json<ItemDetail>("/api/items/shut-in")).body;
  const res = await o.b.go(item.preview);
  const csp = res.headers.get("content-security-policy")!;
  expect(csp).toMatch(/default-src 'none'/);
  expect(csp).toMatch(/sandbox allow-scripts$/);
  expect(csp).not.toMatch(/allow-same-origin|https:/);
  expect(res.headers.getSetCookie()).toEqual([]);
  // the previews' host answers with previews and nothing else
  for (const p of ["/", "/api/items", "/api/me", "/d/shut-in", "/mcp", "/oauth/token"])
    expect((await o.b.go(PREVIEWS + p)).status, p).toBe(404);
  expect((await o.b.go(`${SITE}/${item.media}`)).headers.get("content-security-policy")).toMatch(/script-src 'self'/);
});

test("drafts nobody published in 30 days go, with their files", async () => {
  const { body } = await send(site, makeDraft({ name: "Forgotten" }));
  await site.run("UPDATE versions SET created_at = created_at - 31 * 86400000 WHERE id = ?", body.id);
  await send(site, makeDraft({ name: "Newer" }));
  expect((await o.b.json(`/api/admin/drafts/${body.id}`)).status).toBe(404);
  const bucket = await site.mf.getR2Bucket("FILES");
  expect((await bucket.list({ prefix: body.id })).objects).toEqual([]);
});
