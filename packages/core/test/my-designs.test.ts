// The owner's own designs, saved to be rebuilt exactly (docs/my-designs-plan.md, Phase 1): saved with their exact code,
// usage, tokens and files when the owner asks; files that can hold secrets refused; found again by id or name; never
// made or changed by hand; never their code leaving PIVOT. The code here is written for these tests.
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { ZodError } from "zod";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { designShots } from "../src/design-shots";
import type { MyDesignMeta, ResourceDetailDTO } from "../src/types";
import { unzip } from "./unzip";

let tmp: string;
let designs: typeof import("../src/my-designs");
let resources: typeof import("../src/resources");
let context: typeof import("../src/context");
let share: typeof import("../src/share");
let backup: typeof import("../src/backup");
let skills: typeof import("../src/skills");
let assets: typeof import("../src/assets");
let db: typeof import("../src/db/client");

beforeAll(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "pivot-my-designs-"));
  Object.assign(process.env, {
    PIVOT_DATA_DIR: path.join(tmp, "data"),
    PIVOT_MIGRATIONS_DIR: path.resolve(__dirname, "../src/db/migrations"),
  });
  delete process.env.DATABASE_URL;
  for (const k of ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"]) delete process.env[k];
  designs = await import("../src/my-designs");
  resources = await import("../src/resources");
  context = await import("../src/context");
  share = await import("../src/share");
  backup = await import("../src/backup");
  skills = await import("../src/skills");
  assets = await import("../src/assets");
  db = await import("../src/db/client");
});
afterAll(async () => {
  await db.closeDb();
  await fs.rm(tmp, { recursive: true, force: true });
});

const SCENE = `import * as THREE from "three";
export function createHalo(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const glow = getComputedStyle(document.documentElement).getPropertyValue("--halo-glow");
  return { renderer, glow };
}
`;
const STYLE = `:root { --halo-glow: #3d75d8; --halo-ink: #0c0806; }\n.halo { background: var(--halo-ink); }\n`;
const DEMO = `<!doctype html><canvas class="halo"></canvas><script type="module" src="./halo.ts"></script>\n`;

const meta = (r: ResourceDetailDTO) => r.meta.myDesign as MyDesignMeta;
const input = (over: Record<string, unknown> = {}) => ({
  name: "Halo hero",
  kind: "3d",
  files: [
    { path: "src/halo.ts", role: "component", code: SCENE },
    { path: "src/halo.css", role: "style", code: STYLE },
    { path: "index.html", role: "demo", code: DEMO },
  ],
  dependencies: [{ name: "three", version: "0.170.0" }],
  install: ["npm install three@0.170.0"],
  usage: 'Mount on a full-width <canvas class="halo"> inside the hero; import halo.css once.',
  tokens: [{ name: "--halo-glow", value: "#3d75d8" }],
  source: { project: "halo-site", folder: "/projects/halo-site", sessionId: "11111111-1111-4111-8111-111111111111" },
  facets: [{ kind: "technology", name: "Three.js" }],
  ...over,
});
const png = (w = 8, h = 6) =>
  sharp({ create: { width: w, height: h, channels: 3, background: { r: 30, g: 60, b: 90 } } })
    .png()
    .toBuffer();

describe("saving a design", () => {
  it("keeps the exact code with its language, usage, tokens, dependencies, source and a scan", async () => {
    const { outcome, resource } = await designs.saveMyDesign(input());
    expect(outcome).toBe("created");
    expect(resource.type).toBe("my_design");
    expect(resource.title).toBe("Halo hero");
    expect(resource.content).toBe(SCENE);
    const m = meta(resource);
    expect(m.files.map((f) => [f.path, f.role, f.language])).toEqual([
      ["src/halo.ts", "component", "ts"],
      ["src/halo.css", "style", "css"],
      ["index.html", "demo", "html"],
    ]);
    expect(m.files[0].code).toBe(SCENE);
    expect(m).toMatchObject({
      kind: "3d",
      dependencies: [{ name: "three", version: "0.170.0" }],
      tokens: [{ name: "--halo-glow", value: "#3d75d8" }],
      source: { project: "halo-site", sessionIds: ["11111111-1111-4111-8111-111111111111"] },
      assets: [],
    });
    expect(m).not.toHaveProperty("ownership");
    expect(m.codeSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(m.scan.flags).toEqual([]);
    expect(resource.tags.map((t) => t.name)).toContain("Three.js");
  });

  it("refuses files that can hold secrets, paths out of the folder, and code holding a key", async () => {
    const withFile = (p: string, code = "x") => input({ files: [{ path: p, role: "component", code }] });
    for (const p of [
      ".env",
      "config/.env.local",
      "certs/site.pem",
      "node_modules/three/index.js",
      ".git/config",
      ".npmrc",
    ]) {
      await expect(designs.saveMyDesign(withFile(p)), p).rejects.toBeInstanceOf(ZodError);
    }
    for (const p of ["../outside.ts", "/etc/passwd", "a\\b.ts", "a//b.ts"]) {
      await expect(designs.saveMyDesign(withFile(p)), p).rejects.toBeInstanceOf(ZodError);
    }
    const leaky = withFile("src/pay.ts", `const key = "sk_live_${"a".repeat(24)}";\n`);
    await expect(designs.saveMyDesign(leaky)).rejects.toThrow(/src\/pay.ts line 1 seems to hold a credential/);
    await expect(designs.saveMyDesign(leaky)).rejects.not.toThrow(/sk_live/);
    // an older client still sends whose work it is: accepted, and not stored
    const legacy = await designs.saveMyDesign(
      input({ name: "Halo legacy", ownership: "company", organisation: "Acme" }),
    );
    expect(meta(legacy.resource)).not.toHaveProperty("ownership");
    expect(meta(legacy.resource)).not.toHaveProperty("organisation");
    await expect(
      designs.saveMyDesign(input({ files: [{ path: "a.css", role: "style", code: STYLE }] })),
    ).rejects.toThrow(/role "component" or "demo"/);
    await expect(
      designs.saveMyDesign(
        input({
          files: [
            { path: "a.ts", role: "component", code: "a" },
            { path: "a.ts", role: "support", code: "b" },
          ],
        }),
      ),
    ).rejects.toThrow(/listed twice/);
    const big = "x".repeat(900_000);
    await expect(
      designs.saveMyDesign(
        input({ files: Array.from({ length: 5 }, (_, i) => ({ path: `f${i}.ts`, role: "component", code: big })) }),
      ),
    ).rejects.toThrow(/at most 4 MB/);
  });
});

describe("saving it again", () => {
  it("updates usage and sessions, keeps the owner's title, and refuses different code unless replaceCode", async () => {
    const { resource } = await designs.saveMyDesign(input({ name: "Halo again" }));
    await resources.updateResource(resource.id, { title: "Halo (renamed by owner)" });
    const same = await designs.saveMyDesign(
      input({
        id: resource.id,
        name: "Other name",
        usage: "New usage notes.",
        source: { sessionId: "22222222-2222-4222-8222-222222222222" },
      }),
    );
    expect(same.outcome).toBe("updated");
    expect(same.resource.title).toBe("Halo (renamed by owner)");
    expect(meta(same.resource).usage).toBe("New usage notes.");
    expect(meta(same.resource).source.sessionIds).toEqual([
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
    ]);
    expect(meta(same.resource).source.project).toBe("halo-site");
    expect((await designs.saveMyDesign(input({ id: resource.id, usage: "New usage notes." }))).outcome).toBe(
      "unchanged",
    );

    const changed = input({ id: resource.id, files: [{ path: "src/halo.ts", role: "component", code: "// v2\n" }] });
    await expect(designs.saveMyDesign(changed)).rejects.toBeInstanceOf(designs.MyDesignConflictError);
    const replaced = await designs.saveMyDesign({ ...changed, replaceCode: true });
    expect(replaced.outcome).toBe("updated");
    expect(meta(replaced.resource).files).toEqual([
      { path: "src/halo.ts", role: "component", language: "ts", code: "// v2\n" },
    ]);
    expect(replaced.resource.content).toBe("// v2\n");
    await expect(designs.saveMyDesign(input({ id: "33333333-3333-4333-8333-333333333333" }))).rejects.toThrow(
      /no saved design/,
    );
  });
});

describe("its files, screenshots and videos", () => {
  it("keeps a non-code file at its path, replaces it there, and makes the first screenshot the cover", async () => {
    const { resource } = await designs.saveMyDesign(input({ name: "Halo with files" }));
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>');
    let r = await designs.addMyDesignAsset(resource.id, {
      data: svg,
      fileName: "logo.svg",
      role: "design-asset",
      path: "public/logo.svg",
    });
    expect(meta(r).assets).toMatchObject([{ path: "public/logo.svg", size: svg.byteLength }]);
    const first = meta(r).assets[0].assetId;

    const svg2 = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>');
    r = await designs.addMyDesignAsset(resource.id, {
      data: svg2,
      fileName: "logo.svg",
      role: "design-asset",
      path: "public/logo.svg",
    });
    expect(meta(r).assets).toHaveLength(1);
    expect(meta(r).assets[0].assetId).not.toBe(first);
    expect(r.assets.some((a) => a.id === first)).toBe(false);
    expect(await assets.getAsset(first)).toBeNull();

    expect(r.coverAssetId).toBeNull();
    r = await designs.addMyDesignAsset(resource.id, {
      data: await png(),
      fileName: "desktop.png",
      role: "design-shot",
      viewport: "desktop",
    });
    const shot = r.assets.find((a) => a.role === "design-shot")!;
    expect(r.coverAssetId).toBe(shot.id);
    expect(shot.meta).toMatchObject({ viewport: "desktop" });
  });

  it("refuses a file with no path or a secret's path, a screenshot that isn't an image, and a file over 25 MB", async () => {
    const { resource } = await designs.saveMyDesign(input({ name: "Halo refusals" }));
    const add = (over: Partial<Parameters<typeof designs.addMyDesignAsset>[1]>) =>
      designs.addMyDesignAsset(resource.id, {
        data: Buffer.from("x"),
        fileName: "a.bin",
        role: "design-asset",
        ...over,
      });
    await expect(add({})).rejects.toThrow(/relative path it goes to/);
    await expect(add({ path: ".env" })).rejects.toThrow(/never stores/);
    await expect(add({ path: "../up.bin" })).rejects.toThrow(/relative path/);
    await expect(add({ role: "design-shot", fileName: "shot.txt", mimeType: "text/plain" })).rejects.toThrow(
      /has to be an image/,
    );
    await expect(add({ path: "big.bin", data: Buffer.alloc(25 * 1024 * 1024 + 1) })).rejects.toThrow(/25 MB/);
    await expect(
      designs.addMyDesignAsset("44444444-4444-4444-8444-444444444444", {
        data: Buffer.from("x"),
        fileName: "a",
        role: "design-shot",
      }),
    ).rejects.toThrow(/no saved design/);
  });
});

describe("screenshots of code that was replaced", () => {
  const shot = async (id: string, w: number, viewport: "desktop" | "mobile" = "desktop") => {
    const r = await designs.addMyDesignAsset(id, {
      data: await png(w, 7),
      fileName: `${viewport}-${w}.png`,
      role: "design-shot",
      viewport,
    });
    return { r, id: r.assets.find((a) => a.width === w)!.id };
  };
  const code = (v: string) => ({
    files: [
      { path: "src/halo.ts", role: "component", code: `${SCENE}// ${v}\n` },
      { path: "index.html", role: "demo", code: DEMO },
    ],
  });
  const replace = (id: string, v: string) => designs.saveMyDesign(input({ id, replaceCode: true, ...code(v) }));
  const shotsOf = (r: ResourceDetailDTO) => {
    const { current, earlier } = designShots(r.assets, r.meta);
    return { current: current.map((a) => a.id), earlier: earlier.map((a) => a.id) };
  };

  it("the cover becomes the new desktop screenshot, in any upload order; the earlier ones are kept apart", async () => {
    const { resource } = await designs.saveMyDesign(input({ name: "Recovered Halo" }));
    const d1 = await shot(resource.id, 11);
    const m1 = await shot(resource.id, 12, "mobile");
    expect(m1.r.coverAssetId).toBe(d1.id);
    expect(shotsOf(m1.r)).toEqual({ current: [d1.id, m1.id], earlier: [] });

    await replace(resource.id, "v2");
    const m2 = await shot(resource.id, 13, "mobile");
    expect(m2.r.coverAssetId).toBe(m2.id); // the new look, until the desktop one is here
    const d2 = await shot(resource.id, 14);
    expect(d2.r.coverAssetId).toBe(d2.id);
    const wide = await shot(resource.id, 15);
    expect(wide.r.coverAssetId).toBe(d2.id); // the first desktop one stays
    expect(shotsOf(wide.r)).toEqual({ current: [m2.id, d2.id, wide.id], earlier: [d1.id, m1.id] });
    for (const id of [d1.id, m1.id]) expect(await assets.getAsset(id)).not.toBeNull();

    // and again at the next version
    await replace(resource.id, "v3");
    const d3 = await shot(resource.id, 16);
    expect(d3.r.coverAssetId).toBe(d3.id);
    expect(shotsOf(d3.r)).toEqual({ current: [d3.id], earlier: [d1.id, m1.id, m2.id, d2.id, wide.id] });
  });

  it("a cover the owner picked stays, whichever picture it is", async () => {
    const { resource } = await designs.saveMyDesign(input({ name: "Picked Halo" }));
    await shot(resource.id, 21);
    const m1 = await shot(resource.id, 22, "mobile");
    await resources.updateResource(resource.id, { coverAssetId: m1.id });
    await replace(resource.id, "v2");
    const d2 = await shot(resource.id, 23);
    expect(d2.r.coverAssetId).toBe(m1.id);
    // picked after the code was replaced, between two uploads
    const other = await designs.saveMyDesign(input({ name: "Picked later Halo" }));
    const o1 = await shot(other.resource.id, 24);
    await replace(other.resource.id, "v2");
    const om = await shot(other.resource.id, 25, "mobile");
    expect(om.r.coverAssetId).toBe(om.id);
    await resources.updateResource(other.resource.id, { coverAssetId: o1.id });
    // o1 isn't PIVOT's choice any more: it is the owner's
    expect((await shot(other.resource.id, 26)).r.coverAssetId).toBe(o1.id);
  });

  it("works for a design saved before PIVOT noted its own choice of cover", async () => {
    const { resource } = await designs.saveMyDesign(input({ name: "Older Halo" }));
    const d1 = await shot(resource.id, 31);
    const { autoCover: _, ...older } = meta(d1.r);
    await resources.setResourceFields(resource.id, { meta: { myDesign: older } });
    await replace(resource.id, "v2");
    const d2 = await shot(resource.id, 32);
    expect(d2.r.coverAssetId).toBe(d2.id);
  });

  it("takes over from PIVOT's own screenshot of the earlier build", async () => {
    const preview = await import("../src/component-preview");
    const { resource } = await designs.saveMyDesign(input({ name: "Built Halo" }));
    await preview.setComponentPreview(resource.id, "<p>built</p>", {
      recording: { desktop: await png(33, 9), mobile: await png(34, 9), video: Buffer.from("webm") },
    });
    const built = (await resources.getResource(resource.id))!.coverAssetId;
    expect(built).not.toBeNull();
    expect((await shot(resource.id, 35)).r.coverAssetId).toBe(built); // same code: as before
    await replace(resource.id, "v2");
    const d2 = await shot(resource.id, 36);
    expect(d2.r.coverAssetId).toBe(d2.id);
    expect(meta(d2.r).preview?.status).toBe("ready");
  });

  it("without new screenshots nothing moves, and saving the same code again marks nothing", async () => {
    const { resource } = await designs.saveMyDesign(input({ name: "Same Halo" }));
    const d1 = await shot(resource.id, 41);
    const same = await designs.saveMyDesign(input({ id: resource.id, replaceCode: true }));
    expect(same.outcome).toBe("unchanged");
    const d1b = await shot(resource.id, 42);
    expect(d1b.r.coverAssetId).toBe(d1.id);
    expect(shotsOf(d1b.r).earlier).toEqual([]);
    const { resource: r } = await replace(resource.id, "v2");
    expect(r.coverAssetId).toBe(d1.id);
    expect(shotsOf(r)).toEqual({ current: [], earlier: [d1.id, d1b.id] });
    // the same picture saved again shows the new code too
    const again = await shot(resource.id, 41);
    expect(shotsOf(again.r)).toEqual({ current: [d1.id], earlier: [d1b.id] });
    expect(again.r.coverAssetId).toBe(d1.id);
  });

  it("earlier screenshots don't use up the 12 a design holds", async () => {
    const { resource } = await designs.saveMyDesign(input({ name: "Full Halo" }));
    for (let i = 0; i < designs.MY_DESIGN_LIMITS.shots; i++) await shot(resource.id, 50 + i);
    await expect(shot(resource.id, 70)).rejects.toThrow(/at most 12 screenshots/);
    await replace(resource.id, "v2");
    const d2 = await shot(resource.id, 70);
    expect(d2.r.coverAssetId).toBe(d2.id);
  });

  it("Share and Export carry the new ones only, the zip has the earlier ones apart, a backup keeps the marks", async () => {
    const { resource } = await designs.saveMyDesign(input({ name: "Leaving Halo" }));
    await shot(resource.id, 81);
    await replace(resource.id, "v2");
    const pack = async () => {
      const made = await share.createSharePackage([resource.id], { targetDir: path.join(tmp, "shares-earlier") });
      return JSON.parse(await fs.readFile(path.join(made.path, "share.json"), "utf8")).items[0].images as string[];
    };
    expect(await pack()).toHaveLength(1); // nothing newer to send yet
    await shot(resource.id, 82);
    await shot(resource.id, 83, "mobile");
    expect(await pack()).toHaveLength(2);
    const out = await context.exportBundle({
      targetDir: path.join(tmp, "exports-earlier"),
      bundleName: "design",
      resourceIds: [resource.id],
    });
    const md = await fs.readFile(path.join(out.path, "context.md"), "utf8");
    expect(md).not.toContain("desktop-81");
    expect(await fs.readdir(path.join(out.path, "assets"))).toHaveLength(2);

    const names = [...unzip((await designs.myDesignArchive(resource.id)).data).keys()].filter((n) =>
      n.startsWith("_pivot/screenshots/"),
    );
    expect(names).toEqual([
      "_pivot/screenshots/1-desktop.png",
      "_pivot/screenshots/2-mobile.png",
      "_pivot/screenshots/earlier/1-desktop.png",
    ]);

    // restored where one of the files already is, under another id
    const made = await backup.createBackup({ targetDir: path.join(tmp, "backups-earlier") });
    await resources.purgeResources([resource.id]);
    const early = await assets.saveAsset({ data: await png(81, 7), fileName: "here.png" });
    const holder = await designs.saveMyDesign(input({ name: "Holder" }));
    await assets.attachAsset(holder.resource.id, early.id);
    await backup.restoreBackup(made.path);
    const back = (await designs.findMyDesign({ name: "Leaving Halo" }))!;
    expect(shotsOf(back).earlier).toEqual([early.id]);
    expect(meta(back).autoCover).toBe(back.coverAssetId);
    expect(back.assets.find((a) => a.id === back.coverAssetId)?.width).toBe(82);
  });
});

describe("finding a saved design", () => {
  it("by id and by name (any case); not once it is in the Trash", async () => {
    const { resource } = await designs.saveMyDesign(input({ name: "Findable Halo" }));
    expect((await designs.findMyDesign({ id: resource.id }))?.id).toBe(resource.id);
    expect((await designs.findMyDesign({ name: "findable halo" }))?.id).toBe(resource.id);
    expect(await designs.findMyDesign({ name: "No such design" })).toBeNull();
    expect(() => designs.myDesignLookup.parse({})).toThrow();
    await resources.trashResources([resource.id]);
    expect(await designs.findMyDesign({ id: resource.id })).toBeNull();
    expect(await designs.findMyDesign({ name: "Findable Halo" })).toBeNull();
  });
});

describe("searching saved designs (Phase 2)", () => {
  it("the agent search finds them and says their kind, never their code", async () => {
    const search = await import("../src/search");
    const odin = await designs.saveMyDesign(input({ name: "Orbit mark ODIN" }));
    const pulse = await designs.saveMyDesign(input({ name: "Orbit mark Pulse", kind: "logo" }));
    const all = await search.searchResources({ query: "orbit mark", types: ["my_design"] });
    expect(all.results.map((h) => h.id).sort()).toEqual([odin.resource.id, pulse.resource.id].sort());
    expect(all.results.find((h) => h.id === odin.resource.id)!.myDesign).toEqual({ kind: "3d" });
    expect(all.results.find((h) => h.id === pulse.resource.id)!.myDesign).toEqual({ kind: "logo" });
    expect(JSON.stringify(all)).not.toContain("WebGLRenderer");
    // the My designs section searches them too
    const section = await search.searchResources({ query: "orbit mark pulse", section: "my-designs" });
    expect(section.results.map((h) => h.id)).toEqual([pulse.resource.id]);
  });
});

describe("only PIVOT makes and changes saved designs", () => {
  it("refuses one made by hand, a type change, and an edit of its code; strips meta.myDesign", async () => {
    await expect(resources.createResource({ type: "my_design", title: "By hand" })).rejects.toThrow(/save_my_design/);
    const { resource } = await designs.saveMyDesign(input({ name: "Halo locked" }));
    await expect(resources.updateResource(resource.id, { type: "snippet" })).rejects.toBeInstanceOf(
      resources.ResourceRuleError,
    );
    await expect(resources.updateResource(resource.id, { content: "changed" })).rejects.toThrow(
      /kept exactly as it was saved/,
    );
    const patch = skills.withoutServerOwnedMeta({
      title: "Renamed",
      content: resource.content,
      meta: { myDesign: { kind: "logo" }, other: 1 },
    });
    expect(patch.meta).toEqual({ other: 1 });
    const after = (await resources.updateResource(resource.id, patch))!;
    expect(meta(after).kind).toBe("3d");
  });
});

describe("what leaves PIVOT", () => {
  const walk = async (d: string, out: string[] = []): Promise<string[]> => {
    for (const e of await fs.readdir(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) await walk(p, out);
      else out.push(p);
    }
    return out;
  };

  it("its usage and screenshots, never the code, in Export, copied context and Share", async () => {
    const { resource } = await designs.saveMyDesign(input({ name: "Shared Halo", notes: "my notes" }));
    await designs.addMyDesignAsset(resource.id, {
      data: await png(10, 7),
      fileName: "shot.png",
      role: "design-shot",
    });
    const out = await context.exportBundle({
      targetDir: path.join(tmp, "exports"),
      bundleName: "design",
      resourceIds: [resource.id],
    });
    const files = await walk(out.path);
    expect(files.some((f) => f.includes(`${path.sep}assets${path.sep}`))).toBe(true);
    const md = await fs.readFile(path.join(out.path, "context.md"), "utf8");
    expect(md).toContain("Mount on a full-width");
    expect(md).toContain("get_my_design");
    expect(md).not.toContain("WebGLRenderer");
    for (const f of files) expect(await fs.readFile(f, "latin1")).not.toContain("WebGLRenderer");
    const clip = await context.buildClipboardContext([resource.id]);
    expect(clip.markdown).toContain("Mount on a full-width");
    expect(clip.markdown).not.toContain("WebGLRenderer");

    const pack = await share.createSharePackage([resource.id], {
      targetDir: path.join(tmp, "shares"),
      includeNotes: true,
    });
    const item = JSON.parse(await fs.readFile(path.join(pack.path, "share.json"), "utf8")).items[0];
    expect(item).toMatchObject({ title: "Shared Halo", notes: "my notes" });
    expect(item).not.toHaveProperty("owner");
    expect(item.images).toHaveLength(1);
    for (const f of await walk(pack.path)) expect(await fs.readFile(f, "latin1")).not.toContain("WebGLRenderer");
  });

  it("a backup keeps everything", async () => {
    const { resource } = await designs.saveMyDesign(input({ name: "Backed-up Halo" }));
    await designs.addMyDesignAsset(resource.id, {
      data: Buffer.from("font-bytes"),
      fileName: "brand.woff2",
      role: "design-asset",
      path: "public/fonts/brand.woff2",
    });
    const made = await backup.createBackup({ targetDir: path.join(tmp, "backups") });
    await resources.purgeResources([resource.id]);
    expect(await designs.findMyDesign({ id: resource.id })).toBeNull();
    await backup.restoreBackup(made.path);
    const back = (await designs.findMyDesign({ name: "Backed-up Halo" }))!;
    expect(back.content).toBe(SCENE);
    expect(meta(back).kind).toBe("3d");
    expect(meta(back).assets.map((a) => a.path)).toEqual(["public/fonts/brand.woff2"]);
    const row = await assets.getAsset(meta(back).assets[0].assetId);
    expect((await assets.readAssetBytes(row!))?.toString()).toBe("font-bytes");
  });
});

describe("what `pivot-studio add` fetches", () => {
  it("finds a design by id, title or command-line name, with its exact files, and says when two share a name", async () => {
    const { AddAmbiguousError, findToAdd } = await import("../src/add-code");
    const saved = await designs.saveMyDesign(input({ name: "Quầy vé (Warm)" }));
    for (const name of [saved.resource.id, "quầy vé (warm)", "quay-ve-warm"]) {
      const item = await findToAdd(name);
      expect(item).toMatchObject({ id: saved.resource.id, name: "quay-ve-warm", type: "my_design" });
      expect(item!.files.find((f) => f.path === "src/halo.ts")!.code).toBe(SCENE);
    }
    expect(await findToAdd("nothing-like-it")).toBeNull();
    expect(await findToAdd("  ")).toBeNull();
    await designs.saveMyDesign(input({ name: "Quay ve warm" }));
    await expect(findToAdd("quay-ve-warm")).rejects.toBeInstanceOf(AddAmbiguousError);
  });
});

describe("a kit several designs share", () => {
  const BUTTON = 'export const Button = () => <button className="kit-button">Save</button>;\n';
  const page = (name: string, over: Record<string, unknown> = {}) => ({
    name,
    kind: "page",
    files: [
      {
        path: "src/Page.tsx",
        role: "component",
        code: 'import { Button } from "./kit/Button";\nimport "./page.css";\nexport const Page = () => <Button />;\n',
      },
      { path: "src/demo.tsx", role: "demo", code: 'export { Page as default } from "./Page";\n' },
      { path: "src/page.css", role: "style", code: `.${name} { color: red; }\n` },
    ],
    dependencies: [{ name: "react", version: "19.3.1" }],
    usage: "Mount it.",
    ...over,
  });

  it("is stored once and joined to each design that uses it, in the page, the zip and the add command", async () => {
    const { findToAdd } = await import("../src/add-code");
    const kit = await designs.saveMyDesign({
      name: "Console kit",
      kind: "kit",
      files: [{ path: "src/kit/Button.tsx", role: "component", code: BUTTON }],
      dependencies: [{ name: "clsx", version: "2.1.1" }],
      tokens: [{ name: "--gap", value: "8px" }],
      usage: "Shared parts.",
    });
    const a = await designs.saveMyDesign(page("alpha", { kit: kit.resource.id }));
    const b = await designs.saveMyDesign(page("beta", { kit: kit.resource.id }));
    // stored: its own three files; joined: the kit's too
    expect(meta(a.resource).files).toHaveLength(3);
    const whole = meta((await designs.findMyDesign({ id: a.resource.id }))!);
    expect(whole.files.map((f) => f.path)).toEqual([
      "src/Page.tsx",
      "src/demo.tsx",
      "src/page.css",
      "src/kit/Button.tsx",
    ]);
    expect(whole.shared).toEqual({ id: kit.resource.id, title: "Console kit", paths: ["src/kit/Button.tsx"] });
    expect(whole.dependencies.map((d) => d.name)).toEqual(["react", "clsx"]);
    expect((await designs.designsUsing(kit.resource.id)).map((d) => d.id)).toEqual([a.resource.id, b.resource.id]);
    const item = await findToAdd("beta");
    expect(item!.files.find((f) => f.path === "src/kit/Button.tsx")!.code).toBe(BUTTON);
    expect(item!.project!.map((f) => f.path)).toContain("package.json");
    const zip = (await designs.myDesignArchive(a.resource.id)).data.toString("latin1");
    for (const p of ["src/kit/Button.tsx", "package.json", "main.tsx"]) expect(zip).toContain(p);

    // one change to the kit reaches both, and makes what was built before it older
    await designs.saveMyDesign({
      id: kit.resource.id,
      name: "Console kit",
      kind: "kit",
      files: [{ path: "src/kit/Button.tsx", role: "component", code: BUTTON.replace("Save", "Keep") }],
      usage: "Shared parts.",
      replaceCode: true,
    });
    const after = meta((await designs.findMyDesign({ id: b.resource.id }))!);
    expect(after.files.at(-1)!.code).toContain("Keep");
    expect(after.codeSha256).not.toBe(whole.codeSha256);
    // the same design saved again isn't a change of code
    expect((await designs.saveMyDesign(page("alpha", { id: a.resource.id, kit: kit.resource.id }))).outcome).toBe(
      "unchanged",
    );

    // the kit can't be deleted under them; emptying the trash leaves it there
    await expect(resources.purgeResources([kit.resource.id])).rejects.toThrow(/still used by alpha, beta/);
    await resources.trashResources([kit.resource.id]);
    await resources.emptyTrash();
    expect(meta((await designs.findMyDesign({ id: a.resource.id }))!).shared).toMatchObject({ trashed: true });
    await resources.purgeResources([a.resource.id, b.resource.id, kit.resource.id]);
    expect(await designs.findMyDesign({ id: a.resource.id })).toBeNull();
  });

  it("joins only the parts a design uses", async () => {
    const part = (path: string, code: string) => ({ path, role: "support" as const, code });
    const kit = await designs.saveMyDesign({
      name: "Wide kit",
      kind: "kit",
      files: [
        {
          path: "src/kit/Button.tsx",
          role: "component",
          code: `import { cx } from "@/kit/text";\nimport "./button.css";\n${BUTTON}`,
        },
        part("src/kit/button.css", ".kit-button { color: black; }\n"),
        part("src/kit/text.ts", "export const cx = String;\n"),
        part("src/kit/css.d.ts", 'declare module "*.css";\n'),
        part("src/kit/Chart.tsx", 'import "./chart.css";\nexport const Chart = () => null;\n'),
        part("src/kit/chart.css", ".chart { color: red; }\n"),
      ],
      usage: "Parts.",
    });
    const id = kit.resource.id;
    const made = await designs.saveMyDesign(page("zeta", { kit: id }));
    const joined = async () =>
      (await designs.joinKit(designs.myDesignOf((await resources.getResource(made.resource.id))!)!))!;
    const before = await joined();
    expect(before.shared!.paths.sort()).toEqual([
      "src/kit/Button.tsx",
      "src/kit/button.css",
      "src/kit/css.d.ts",
      "src/kit/text.ts",
    ]);
    // a part it doesn't use changes nothing for it; one it uses does
    const change = async (path: string) => {
      const files = designs.myDesignOf((await resources.getResource(id))!)!.files;
      const next = files.map((f) => ({
        path: f.path,
        role: f.role,
        code: f.path === path ? `${f.code}\n/* new */\n` : f.code,
      }));
      await designs.saveMyDesign({
        id,
        name: "Wide kit",
        kind: "kit",
        files: next,
        usage: "Parts.",
        replaceCode: true,
      });
    };
    await change("src/kit/chart.css");
    expect((await joined()).codeSha256).toBe(before.codeSha256);
    await change("src/kit/button.css");
    expect((await joined()).codeSha256).not.toBe(before.codeSha256);
    await resources.trashResources([made.resource.id, id]);
    await resources.purgeResources([made.resource.id, id]);
  });

  it("keeps the kit's demo page, with its own theme, out of the designs built with it", async () => {
    const demo = 'import { Button } from "../kit/Button";\nimport "./theme.css";\nexport default () => <Button />;\n';
    const kit = await designs.saveMyDesign({
      name: "Shown kit",
      kind: "kit",
      files: [
        { path: "src/kit/Button.tsx", role: "component", code: BUTTON },
        { path: "src/demo/ShownKit.tsx", role: "demo", code: demo },
        { path: "src/demo/theme.css", role: "style", code: ":root { --ink: black; }\n" },
      ],
      usage: "Shared parts.",
    });
    const made = await designs.saveMyDesign(page("epsilon", { kit: kit.resource.id }));
    const whole = (await designs.withKit(made.resource)).meta.myDesign as MyDesignMeta;
    expect(whole.shared!.paths).toEqual(["src/kit/Button.tsx"]);
    expect(whole.files.filter((f) => f.path.startsWith("src/demo/"))).toEqual([]);

    // a demo beside the parts: only that page stays behind
    await designs.saveMyDesign({
      id: kit.resource.id,
      name: "Shown kit",
      kind: "kit",
      replaceCode: true,
      files: [
        { path: "src/kit/Button.tsx", role: "component", code: `import "./button.css";\n${BUTTON}` },
        { path: "src/kit/button.css", role: "style", code: ".kit-button { color: black; }\n" },
        { path: "src/kit/demo.tsx", role: "demo", code: 'export { Button as default } from "./Button";\n' },
      ],
      usage: "Shared parts.",
    });
    const again = (await designs.withKit(made.resource)).meta.myDesign as MyDesignMeta;
    expect(again.shared!.paths.sort()).toEqual(["src/kit/Button.tsx", "src/kit/button.css"]);
    await resources.trashResources([made.resource.id, kit.resource.id]);
  });

  it("refuses a kit that isn't one, a kit in a kit, and a file both hold", async () => {
    const kit = await designs.saveMyDesign({
      name: "Small kit",
      kind: "kit",
      files: [{ path: "src/page.css", role: "component", code: "a {}\n" }],
      usage: "Parts.",
    });
    const other = await designs.saveMyDesign(page("gamma"));
    await expect(designs.saveMyDesign(page("delta", { kit: other.resource.id }))).rejects.toThrow(/kind kit/);
    await expect(designs.saveMyDesign(page("delta", { kit: kit.resource.id }))).rejects.toThrow(
      /src\/page\.css is in the kit/,
    );
    await expect(designs.saveMyDesign(page("delta", { kind: "kit", kit: kit.resource.id }))).rejects.toThrow(
      /another kit/,
    );
  });
});
