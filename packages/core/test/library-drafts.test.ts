// Preparing a saved design for the public library (docs/hosted-library-requirements.md §8): what is refused and why,
// what goes into the zip, the seal, and that the design itself is never changed. npm, the build and the browser are
// stood in for here; library-frame.test.ts opens the real closed frame.
import fs from "node:fs/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import { createHash } from "node:crypto";
import path from "node:path";
import zlib from "node:zlib";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sealText } from "../src/library-fields";
import type { FrameReport } from "../src/library-frame";
import type { MyDesignMeta } from "../src/types";
import { unzip } from "./unzip";

let tmp: string;
let lib: typeof import("../src/library-drafts");
let send: typeof import("../src/library-send");
let designs: typeof import("../src/my-designs");
let resources: typeof import("../src/resources");
let components: typeof import("../src/components");
let db: typeof import("../src/db/client");

beforeAll(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "pivot-library-"));
  Object.assign(process.env, {
    PIVOT_DATA_DIR: path.join(tmp, "data"),
    PIVOT_MIGRATIONS_DIR: path.resolve(__dirname, "../src/db/migrations"),
  });
  delete process.env.DATABASE_URL;
  for (const k of ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"]) delete process.env[k];
  lib = await import("../src/library-drafts");
  send = await import("../src/library-send");
  designs = await import("../src/my-designs");
  resources = await import("../src/resources");
  components = await import("../src/components");
  db = await import("../src/db/client");
});
afterAll(async () => {
  await db.closeDb();
  await fs.rm(tmp, { recursive: true, force: true });
});

/** A TrueType file with nothing but a `name` table, saying this of its licence. */
function font(licence: string) {
  const strings = [
    [0, "Copyright 2030 The Test Font Authors"],
    [1, "Test Sans"],
    [14, licence],
  ] as const;
  const bodies = strings.map(([, s]) => Buffer.from(s, "utf16le").swap16());
  const table = Buffer.alloc(6 + 12 * strings.length);
  table.writeUInt16BE(strings.length, 2);
  table.writeUInt16BE(table.length, 4);
  let at = 0;
  strings.forEach(([id], i) => {
    [3, 1, 0x409, id, bodies[i].length, at].forEach((n, k) => table.writeUInt16BE(n, 6 + i * 12 + k * 2));
    at += bodies[i].length;
  });
  const name = Buffer.concat([table, ...bodies]);
  const head = Buffer.alloc(28);
  head.writeUInt32BE(0x00010000, 0);
  head.writeUInt16BE(1, 4);
  head.write("name", 12, "latin1");
  head.writeUInt32BE(28, 20);
  head.writeUInt32BE(name.length, 24);
  return Buffer.concat([head, name]);
}

const PACKAGES: Record<string, { version: string; license: string; dev?: boolean }> = {
  react: { version: "19.3.1", license: "MIT" },
  "react-dom": { version: "19.3.1", license: "MIT" },
  vite: { version: "8.4.5", license: "MIT", dev: true },
};
const frame = (over: Partial<FrameReport["desktop"]> = {}, shot = Buffer.alloc(0)): FrameReport => {
  const visit = { areas: ["Overview", "Orders"], missed: [], errors: [], outside: [], ...over };
  return {
    desktop: visit,
    phone: { ...visit, errors: [], outside: [] },
    shots: { desktop: shot, tablet: shot, phone: shot },
  };
};

let picture: Buffer;
let extra: typeof PACKAGES;
const ok = { code: 0, out: "" };

beforeEach(async () => {
  extra = {};
  picture = await sharp({ create: { width: 1440, height: 900, channels: 3, background: "#fff" } })
    .png()
    .toBuffer();
  const all = () => ({ ...PACKAGES, ...extra });
  const write = async (dir: string, f: string, text: string) => {
    await fs.mkdir(path.dirname(path.join(dir, f)), { recursive: true });
    await fs.writeFile(path.join(dir, f), text);
  };
  Object.assign(lib.draftDeps, {
    lock: async (dir: string) => {
      const pkg = JSON.parse(await fs.readFile(path.join(dir, "package.json"), "utf8"));
      for (const n of [...Object.keys(pkg.dependencies), ...Object.keys(pkg.devDependencies)])
        extra[n] ??= PACKAGES[n] ?? { version: "1.2.3", license: "MIT", dev: true };
      const packages: Record<string, unknown> = {
        "": { name: pkg.name, dependencies: pkg.dependencies, devDependencies: pkg.devDependencies },
      };
      for (const [n, p] of Object.entries(all()))
        packages[`node_modules/${n}`] = {
          version: p.version,
          resolved: `https://registry.npmjs.org/${n}/-/${n}-${p.version}.tgz`,
          ...(p.dev ? { dev: true } : {}),
        };
      await write(dir, "package-lock.json", JSON.stringify({ lockfileVersion: 3, packages }));
      return ok;
    },
    install: async (dir: string) => {
      for (const [n, p] of Object.entries(all())) {
        await write(dir, `node_modules/${n}/package.json`, JSON.stringify({ name: n, ...p }));
        await write(dir, `node_modules/${n}/LICENSE`, `The licence of ${n}`);
      }
      // the two build tools: one says nothing, the other writes a page with its script and stylesheet
      await write(dir, "node_modules/typescript/bin/tsc", "");
      await write(
        dir,
        "node_modules/vite/bin/vite.js",
        `const fs=require("fs");const d=process.argv.includes("--config")?"preview-dist":"dist";fs.mkdirSync(d+"/assets",{recursive:true});
fs.writeFileSync(d+"/index.html",'<!doctype html><script type="module" crossorigin src="/assets/a.js"></script><link rel="stylesheet" crossorigin href="/assets/a.css"><div id="root"></div>');
fs.writeFileSync(d+"/assets/a.js",'console.log("$& </script>")');fs.writeFileSync(d+"/assets/a.css","body{color:red}");`,
      );
      return ok;
    },
    audit: async () => ({ code: 1, out: JSON.stringify({ metadata: { vulnerabilities: { high: 2, low: 0 } } }) }),
    offlineWrapper: async () => null,
    tryPreview: async () => frame({}, picture),
    mockupCheck: async () => [{ level: "warning", rule: "touch-target", what: "small" }],
  });
});

const PAGE = `import { Mark } from "./logo";
import "./app.css";
export function Desk() { return <main><Mark />Orders</main>; }`;
let n = 0;
async function design(over: Record<string, unknown> = {}, files: { path: string; role: string; code: string }[] = []) {
  const { resource } = await designs.saveMyDesign({
    name: `Desk ${++n}`,
    kind: "page",
    files: [
      { path: "src/desk.tsx", role: "component", code: PAGE },
      { path: "src/logo.tsx", role: "support", code: "export const Mark = () => <b>D</b>;" },
      { path: "src/demo.tsx", role: "demo", code: 'import { Desk } from "./desk";\nexport default () => <Desk />;' },
      {
        path: "src/app.css",
        role: "style",
        code: ":root{--brand:#17594a}@keyframes rise{}@media (max-width: 834px){main{padding:0}}",
      },
      ...files,
    ],
    dependencies: [
      { name: "react", version: "^19.0.0" },
      { name: "react-dom", version: "^19.0.0" },
    ],
    usage: "A desk for a small shop: orders, stock and people. `<Desk />` fills the window.\n\n- **Data:** sample.",
    tokens: [{ name: "--brand", value: "#17594a" }],
    source: { project: "Shop samples", folder: "/Users/someone/work/desk" },
    facets: [
      { kind: "pageType", name: "Dashboard" },
      { kind: "visualStyle", name: "Minimal" },
    ],
    ...over,
  });
  return resource;
}
async function prepared(id: string) {
  const { draft, finished } = await lib.prepareDraft({ id });
  expect(draft.status).toBe("preparing");
  await finished;
  return (await lib.getDraft(draft.id))!;
}

describe("a design that may be passed on", () => {
  it("becomes a sealed draft: exact versions, licences, pictures, card and prompt", async () => {
    await lib.saveLibrarySettings({ licence: "Use it, don't sell it.", privateNames: ["Orders", "Acme"] });
    const r = await design();
    const before = (await resources.getResource(r.id))!;
    const d = await prepared(r.id);
    expect(d.report.refused).toEqual([]);
    expect([d.status, d.step, d.gaps]).toEqual(["ready", "seal", []]);
    expect(d.report.steps.map((s) => s.step)).toEqual([
      ...["freeze", "assemble", "lock", "install", "build", "bundle"],
      ...["try", "check", "picture", "describe", "licences", "seal"],
    ]);
    expect(d.fields).toEqual({
      name: r.title,
      description: "A desk for a small shop: orders, stock and people.",
      kind: "Project",
      type: "Dashboard",
      colour: "Teal",
      styles: ["Minimal"],
    });
    const zip = unzip((await lib.draftPart(d.id, "files.zip"))!.data);
    const text = (p: string) => zip.get(p)!.toString("utf8");
    expect([...zip.keys()].sort()).toEqual(d.manifest!.files.map((f) => f.path).sort());
    expect(JSON.parse(text("package.json")).dependencies).toEqual({ react: "19.3.1", "react-dom": "19.3.1" });
    expect(JSON.parse(text("package-lock.json")).packages[""].dependencies.react).toBe("19.3.1");
    expect(text("LICENSE.md")).toBe("Use it, don't sell it.\n");
    // what it runs on is named with its licence; what only builds it isn't inside
    expect(text("THIRD_PARTY.md")).toContain("The licence of react-dom");
    expect(text("THIRD_PARTY.md")).not.toContain("vite");
    // nothing of where it came from leaves with it
    const everything =
      [...zip.values()].map((b) => b.toString("utf8")).join("\n") + d.prompt + JSON.stringify(d.fields);
    for (const s of ["/Users/", "Shop samples", r.id]) expect(everything).not.toContain(s);
    // the preview is one page, with its own script and stylesheet
    const html = (await lib.draftPart(d.id, "preview.html"))!.data.toString("utf8");
    expect(html).toContain('<script type="module">console.log("$& <\\/script>")</script>');
    expect(html).toContain("<style>body{color:red}</style>");
    expect(d.report.warnings.join("\n")).toMatch(/"Orders" is on your private list and is in src\/desk\.tsx/);
    expect(d.report.warnings.join("\n")).not.toContain("Acme");
    expect(d.report.warnings.join("\n")).toContain("2 high (npm audit)");
    // and the design is as it was
    expect(await resources.getResource(r.id)).toEqual(before);
  });

  it("has a prompt with the eight points, its own parts, and no code", async () => {
    const d = await prepared((await design()).id);
    for (let i = 1; i <= 8; i++) expect(d.prompt).toMatch(new RegExp(`^## ${i}\\. `, "m"));
    expect(d.prompt).toContain("`src/desk.tsx`: Desk");
    expect(d.prompt).toContain("`--brand`");
    expect(d.prompt).toContain("`src/logo.tsx`");
    expect(d.prompt).toContain("{{FILES_LINK}}");
    expect(d.prompt).toContain("{{FILES_SHA256}}");
    expect(d.prompt).not.toContain("<Mark />");
  });

  it("takes the owner's corrections and seals again, and never rewrites their prompt", async () => {
    const d = await prepared((await design({ facets: [] })).id);
    expect(d.gaps).toEqual(["its type", "its style"]);
    const named = (await lib.updateDraft(d.id, { name: "Front desk", type: "Dashboard", styles: ["Minimal"] }))!;
    expect(named.gaps).toEqual([]);
    expect(named.prompt).toContain('the design of "Front desk"');
    expect(named.manifest!.seal).not.toBe(d.manifest!.seal);
    expect(named.manifest!.files).toEqual(d.manifest!.files);
    const own = (await lib.updateDraft(d.id, { prompt: 'My words about "Front desk"' }))!;
    const again = (await lib.updateDraft(d.id, { name: "Shop desk" }))!;
    expect([own.promptEdited, again.prompt]).toEqual([true, 'My words about "Front desk"']);
    await expect(lib.updateDraft(d.id, { description: "See /Users/someone/work/desk" })).rejects.toThrow("folder");
    await expect(lib.updateDraft(d.id, { status: "published" })).rejects.toThrow();
  });

  it("keeps the owner's corrections when it is prepared again, and nothing older than the design", async () => {
    const r = await design({ facets: [{ kind: "pageType", name: "Dashboard" }] });
    const a = await prepared(r.id);
    await lib.updateDraft(a.id, { styles: ["Glass"], colour: "Pink", prompt: "My own prompt" });
    const b = await prepared(r.id);
    expect(b.fields).toMatchObject({ name: a.fields.name, type: "Dashboard", styles: ["Glass"], colour: "Pink" });
    expect([b.prompt, b.promptEdited, b.gaps]).toEqual(["My own prompt", true, []]);
    expect(b.manifest!.seal).not.toBe(a.manifest!.seal);
    // a third time, from a draft nobody touched
    expect((await prepared(r.id)).fields).toEqual(b.fields);

    // the design is renamed and its code changes: a name nobody corrected follows, and the prompt is written anew
    await resources.updateResource(r.id, { title: "Counter" });
    const saved = await resources.getResource(r.id);
    const { kind, usage, files, dependencies, tokens } = saved!.meta.myDesign!;
    await designs.saveMyDesign({
      id: r.id,
      replaceCode: true,
      ...{ name: "Counter", kind, usage, dependencies, tokens },
      files: files.map(({ path, role, code }) => ({ path, role, code: code.replace("Orders", "Sales") })),
    });
    const c = await prepared(r.id);
    expect(c.fields).toMatchObject({ name: "Counter", styles: ["Glass"], colour: "Pink" });
    expect(c.promptEdited).toBe(false);
    expect(c.prompt).toContain('the design of "Counter"');
    expect(c.report.warnings.join(" ")).toContain("prompt you corrected");
  });

  it("gives the same zip for the same design, and keeps it when the design changes", async () => {
    const r = await design();
    const [a, b] = [await prepared(r.id), await prepared(r.id)];
    const zip = (d: typeof a) => d.manifest!.parts.find((p) => p.name === "files.zip")!.sha256;
    expect(zip(a)).toBe(zip(b));
    await resources.trashResources([r.id]);
    expect((await lib.draftPart(a.id, "files.zip"))!.data.length).toBeGreaterThan(0);
    await expect(lib.prepareDraft({ id: r.id })).rejects.toThrow("My designs");
  });

  it("waits for its kit and carries the kit's files", async () => {
    const kit = await design({ kind: "kit", name: "Desk kit" }, []);
    const { resource } = await designs.saveMyDesign({
      name: "Kit user",
      kind: "page",
      files: [
        {
          path: "app.tsx",
          role: "component",
          code: 'import { Desk } from "@/desk";\nexport const App = () => <Desk />;',
        },
        { path: "main-demo.tsx", role: "demo", code: 'export { App as default } from "./app";' },
      ],
      dependencies: [{ name: "react", version: "^19.0.0" }],
      usage: "Uses the kit.",
      kit: kit.id,
    });
    const d = await prepared(resource.id);
    expect(d.report.refused).toEqual([]);
    expect(d.report.waiting.join()).toContain('Its kit, "Desk kit", has to be published first.');
    expect(d.manifest!.files.map((f) => f.path)).toContain("src/desk.tsx");
  });
});

describe("a design that may not", () => {
  const why = async (id: string) => {
    const d = await prepared(id);
    expect([d.status, d.manifest]).toEqual(["refused", null]);
    return `${d.step}: ${d.report.refused.join(" ")}`;
  };

  it("holds an address or a folder of this computer", async () => {
    const r = await design({}, [
      {
        path: "src/api.ts",
        role: "support",
        code: 'export const a = 1;\nexport const API = "http://localhost:3000/api";',
      },
      { path: "src/where.ts", role: "support", code: 'export const w = "/Users/someone/work/desk/x.png";' },
    ]);
    const said = await why(r.id);
    expect(said).toContain("freeze: src/api.ts line 2 holds an address of this computer");
    expect(said).toContain("src/where.ts line 1 holds a folder of this computer.");
    expect(said).toContain("src/where.ts names the folder or design session it was saved from.");
  });

  it("holds a key that was put in after it was saved", async () => {
    const r = await design();
    // saving refuses a key, so one can only get there past it
    const { getDb } = await import("../src/db/client");
    const { resources: table } = await import("../src/db/schema");
    const { eq } = await import("drizzle-orm");
    const m = structuredClone(r.meta.myDesign as MyDesignMeta);
    m.files[1].code += `\nconst k = "sk_live_${"a1".repeat(12)}";`;
    await (
      await getDb()
    )
      .update(table)
      .set({ meta: { myDesign: m } })
      .where(eq(table.id, r.id));
    expect(await why(r.id)).toContain("freeze: src/logo.tsx line 2 seems to hold a key or token.");
  });

  it("has a font that doesn't say it may be passed on", async () => {
    const add = async (licence: string) => {
      const r = await design();
      await designs.addMyDesignAsset(r.id, {
        data: font(licence),
        fileName: "test.ttf",
        mimeType: "font/ttf",
        role: "design-asset",
        path: "src/fonts/test.ttf",
      });
      return r.id;
    };
    expect(await why(await add("Desktop licence only"))).toMatch(
      /^licences: src\/fonts\/test\.ttf: the font "Test Sans" doesn't say it may be passed on \(it says: Desktop licence only\)/,
    );
    const free = await prepared(await add("https://openfontlicense.org"));
    expect(free.status).toBe("ready");
    const notice = unzip((await lib.draftPart(free.id, "files.zip"))!.data)
      .get("THIRD_PARTY.md")!
      .toString("utf8");
    expect(notice).toContain("Copyright 2030 The Test Font Authors");
    expect(notice).toContain("SIL OPEN FONT LICENSE Version 1.1");
  });

  it("runs on a package whose licence isn't on the list", async () => {
    extra = { charts: { version: "2.0.0", license: "GPL-3.0-only" } };
    expect(await why((await design()).id)).toContain('licences: charts 2.0.0 has the licence "GPL-3.0-only"');
  });

  it("breaks or reaches outside in its closed frame", async () => {
    lib.draftDeps.tryPreview = async () => frame({ outside: ["https://example.com/x.js"] }, picture);
    expect(await why((await design()).id)).toBe(
      "try: On a desktop it reached outside its frame: https://example.com/x.js",
    );
  });

  it("isn't whole, or is somebody else's", async () => {
    const lone = await design({}, [
      { path: "src/more.tsx", role: "support", code: 'import { x } from "./gone";\nexport const y = x;' },
    ]);
    expect(await why(lone.id)).toContain("assemble: 1 file isn't saved: ./gone");
    const code = `export function Orbit() { return <div>${"theirs ".repeat(80)}</div>; }`;
    await components.saveComponent({
      provider: "21st",
      providerId: 777,
      name: "Orbit",
      author: { name: "Someone", username: "someone" },
      pageUrl: "https://21st.dev/@someone/components/orbit",
      files: [{ path: "components/ui/orbit.tsx", role: "component", language: "tsx", code }],
      licence: { spdx: "MIT", source: "component_page" },
      status: "fetched",
    });
    const taken = await design({}, [{ path: "src/orbit.tsx", role: "support", code: `${code}\n` }]);
    expect(await why(taken.id)).toContain('src/orbit.tsx is the same as the saved component "Orbit"');
    await expect(lib.prepareDraft({ name: "Orbit" })).rejects.toThrow("Only a design saved in My designs");
  });
});

describe("sending a draft", () => {
  let site: http.Server;
  let got: { url: string; key?: string; body: Buffer; type: string }[];
  let answer: { status: number; body: unknown };
  const sha = (d: Buffer | string) => createHash("sha256").update(d).digest("hex");

  beforeEach(async () => {
    got = [];
    answer = { status: 201, body: { id: "draft-1", url: "http://library/drafts/draft-1" } };
    site = http.createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      got.push({
        url: `${req.method} ${req.url}`,
        key: req.headers.authorization,
        type: req.headers["content-type"] ?? "",
        body: Buffer.concat(chunks),
      });
      res.writeHead(answer.status, { "content-type": "application/json" }).end(JSON.stringify(answer.body));
    });
    await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
    process.env.LIBRARY_URL = `http://127.0.0.1:${(site.address() as AddressInfo).port}/`;
    process.env.LIBRARY_UPLOAD_KEY = "a-key";
  });
  afterEach(async () => {
    delete process.env.LIBRARY_URL;
    delete process.env.LIBRARY_UPLOAD_KEY;
    await fs.rm(path.join(tmp, "data/pivot-scratch.json"), { force: true });
    await new Promise((r) => site.close(r));
  });

  it("sends the sealed files and named fields, and nothing private (check 4)", async () => {
    await lib.saveLibrarySettings({ licence: "Use it, don't sell it.", privateNames: ["Orders", "Acme"] });
    const r = await design({ source: { project: "Shop samples", folder: "/Users/someone/work/desk", sessionIds: [] } });
    const d = await prepared(r.id);
    expect(d.report.warnings.join()).toContain('"Orders" is on your private list');
    expect(await send.sendDraft(d.id)).toEqual({ id: "draft-1", url: "http://library/drafts/draft-1" });

    expect(got.map((g) => [g.url, g.key])).toEqual([["POST /api/drafts", "Bearer a-key"]]);
    const form = await new Response(new Uint8Array(got[0].body), {
      headers: { "content-type": got[0].type },
    }).formData();
    const sent = JSON.parse(String(form.get("draft")));
    expect(Object.keys(sent).sort()).toEqual(["fields", "kit", "manifest", "prompt", "report", "slug", "source"]);
    expect(Object.keys(sent.report).sort()).toEqual(["areas", "check", "madeWith", "steps", "swatches"]);
    expect(sent.manifest.seal).toBe(sha(sealText(sent.manifest, sent.fields, sent.prompt)));
    const words = [JSON.stringify(sent)];
    for (const p of sent.manifest.parts) {
      const data = Buffer.from(await (form.get(p.name) as File).arrayBuffer());
      expect(sha(data)).toBe(p.sha256);
      words.push(
        p.name === "files.zip"
          ? [...unzip(data).values()].map((b) => b.toString("utf8")).join()
          : data.toString("utf8"),
      );
    }
    const everything = words.join("\n");
    for (const s of ["/Users/", "Shop samples", "private list", "Acme", r.id, d.id, tmp, "a-key"])
      expect(everything).not.toContain(s);
  });

  it("knows a design by the same name every time, and asks how it stands there", async () => {
    answer = { status: 200, body: { published: null, draft: null, withdrawn: false, url: null } };
    expect(await send.libraryStanding("some-design")).toMatchObject({ withdrawn: false });
    expect(got[0].url).toBe(`GET /api/drafts/${send.sourceOf("some-design")}`);
    expect(send.sourceOf("some-design")).not.toContain("some-design");
  });

  it("doesn't send without a library, a finished draft, or to a site it mustn't reach", async () => {
    await lib.saveLibrarySettings({ licence: "" });
    const d = await prepared((await design()).id);
    const empty = await prepared((await design({ facets: [] })).id);
    await expect(send.sendDraft(empty.id)).rejects.toThrow(/Still to fill in: /);
    await expect(send.sendDraft("00000000-0000-4000-8000-000000000000")).rejects.toThrow(/Prepare the design again/);
    process.env.LIBRARY_URL = "http://library.example";
    await expect(send.sendDraft(d.id)).rejects.toThrow("https://");
    process.env.LIBRARY_URL = "https://library.example";
    await expect(send.sendDraft(d.id)).rejects.toThrow(/licence isn't inside/);
    await fs.writeFile(path.join(tmp, "data/pivot-scratch.json"), "{}");
    await expect(send.sendDraft(d.id)).rejects.toThrow(/scratch PIVOT only sends to a library on this computer/);
    delete process.env.LIBRARY_URL;
    expect(send.librarySite()).toEqual({ url: null, ready: false });
    await expect(send.sendDraft(d.id)).rejects.toThrow(/No library is set/);
    expect(got).toEqual([]);
  });

  it("keeps the draft and says why when the library refuses or doesn't answer", async () => {
    const d = await prepared((await design()).id);
    answer = { status: 403, body: { error: "The library doesn't know this upload key." } };
    await expect(send.sendDraft(d.id)).rejects.toThrow("The library doesn't know this upload key.");
    process.env.LIBRARY_URL = "http://127.0.0.1:9";
    await expect(send.sendDraft(d.id)).rejects.toThrow(/didn't answer/);
    expect((await lib.getDraft(d.id))?.status).toBe("ready");
  });
});

describe("keeping drafts", () => {
  it("removes one with its files, and those untouched for 30 days", async () => {
    const r = await design();
    const [a, b] = [await prepared(r.id), await prepared(r.id)];
    const folder = (id: string) => path.join(tmp, "data", "library", id);
    expect((await fs.readdir(folder(a.id))).length).toBe(6);
    expect(await lib.deleteDraft(a.id)).toBe(true);
    expect(await fs.readdir(folder(a.id)).catch(() => [])).toEqual([]);
    expect(await lib.getDraft(a.id)).toBeNull();
    await lib.sweepDrafts(new Date(Date.now() + 29 * 86_400_000));
    expect(await lib.getDraft(b.id)).not.toBeNull();
    await lib.sweepDrafts(new Date(Date.now() + 31 * 86_400_000));
    expect(await lib.listDrafts()).toEqual([]);
  });
});

describe("licences and colours", () => {
  it("reads a licence expression", async () => {
    const { licenceAllowed } = await import("../src/licences");
    expect(["MIT", "(MIT OR GPL-3.0)", "Apache-2.0 AND MIT"].every(licenceAllowed)).toBe(true);
    expect(["GPL-3.0", "MIT AND GPL-3.0", "unknown", "SEE LICENSE IN x"].some(licenceAllowed)).toBe(false);
  });
  it("reads a compressed WOFF's licence too", async () => {
    const { fontLicence } = await import("../src/licences");
    const ttf = font("http://scripts.sil.org/OFL");
    const name = ttf.subarray(28);
    const packed = zlib.deflateSync(name);
    const head = Buffer.alloc(64);
    head.write("wOFF", 0, "latin1");
    head.writeUInt16BE(1, 12);
    head.write("name", 44, "latin1");
    [64, packed.length, name.length].forEach((v, i) => head.writeUInt32BE(v, 48 + i * 4));
    expect(fontLicence(Buffer.concat([head, packed]))).toMatchObject({ family: "Test Sans", ofl: true });
    expect(fontLicence(Buffer.from("not a font at all"))).toBeNull();
  });
  it("names a colour", async () => {
    const { accentOf, colourName } = await import("../src/library-fields");
    const names = [
      "#141413",
      "#888",
      "#b3500f",
      "#17594a",
      "#2b59d9",
      "rgb(200 30 40)",
      "#e84a9b",
      "#f2c230",
      "#8a4fd8",
    ];
    expect(names.map(colourName)).toEqual([
      ...["Black", "Grey", "Orange", "Teal", "Blue", "Red", "Pink", "Yellow", "Purple"],
    ]);
    expect(
      accentOf([
        { name: "--accent", value: "var(--ink)" },
        { name: "--ink", value: "#111" },
      ]),
    ).toBe("#111");
    expect(colourName("var(--x)")).toBeNull();
    // a kit has none of its own: the page that shows it says which
    const kit = {
      kind: "kit" as const,
      usage: "Parts.",
      tokens: [],
      files: [
        { path: "src/kit/Button.tsx", role: "component", code: "export const Button = () => null;" },
        { path: "src/kit/kit.css", role: "style", code: ".b { --accent: #2b59d9; }" },
        { path: "src/demo/Kit.tsx", role: "demo", code: "export default () => null;" },
        { path: "src/demo/theme.css", role: "style", code: "/* --accent: red */ .app { --accent: #17594a; }" },
      ],
    };
    const { proposeFields } = await import("../src/library-fields");
    expect(proposeFields({ title: "Kit", description: "", tags: [], design: kit }).colour).toBe("Teal");
  });
});
