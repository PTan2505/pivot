// Building a component's preview on this machine (docs/component-store-plan.md, Phase 5). The components here are
// fixtures written for the test (no 21st code), and the npm install is stubbed with React from this checkout and a
// fake package, so the tests run offline; one test runs the real npm on a local package to prove install scripts
// never run.
import fs from "node:fs";
import fsp from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

let tmp: string;
let comps: typeof import("../src/components");
let build: typeof import("../src/preview-build");
let preview: typeof import("../src/component-preview");
let server: typeof import("../src/preview-server");
let resources: typeof import("../src/resources");
let db: typeof import("../src/db/client");
const installs: string[] = [];
const manifests: { dependencies: Record<string, string> }[] = [];

const webRequire = createRequire(path.resolve(__dirname, "../../../apps/web/package.json"));
const pkgDir = (name: string) => path.dirname(webRequire.resolve(`${name}/package.json`));

beforeAll(async () => {
  tmp = await fsp.mkdtemp(path.join(os.tmpdir(), "pivot-build-"));
  Object.assign(process.env, {
    PIVOT_DATA_DIR: path.join(tmp, "data"),
    PIVOT_MIGRATIONS_DIR: path.resolve(__dirname, "../src/db/migrations"),
  });
  delete process.env.DATABASE_URL;
  for (const k of ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"]) delete process.env[k];
  comps = await import("../src/components");
  build = await import("../src/preview-build");
  preview = await import("../src/component-preview");
  server = await import("../src/preview-server");
  resources = await import("../src/resources");
  db = await import("../src/db/client");
  // the fidelity check's browser step: a test of its own drives Chromium (fidelity.test.ts)
  build.buildDeps.checkPage = async () => ({ errors: [], blocked: [], empty: false });
  // and its fetch of 21st's image: never the network in a test
  build.buildDeps.referenceImage = async () => ({ note: "There is no 21st preview image to compare with." });
  // offline npm: React and React DOM from this checkout, and a fake package standing in for an npm dependency
  build.buildDeps.npmInstall = async (dir: string) => {
    installs.push(dir);
    const nm = path.join(dir, "node_modules");
    await fsp.mkdir(nm, { recursive: true });
    for (const name of ["react", "react-dom", "scheduler"]) {
      await fsp.symlink(pkgDir(name), path.join(nm, name), "junction").catch(() => {});
    }
    await fsp.mkdir(path.join(nm, "fixture-greeting"), { recursive: true });
    await fsp.writeFile(
      path.join(nm, "fixture-greeting", "package.json"),
      JSON.stringify({ name: "fixture-greeting", version: "1.0.0", main: "index.js" }),
    );
    await fsp.writeFile(path.join(nm, "fixture-greeting", "index.js"), 'exports.greet = (n) => "Hello, " + n;');
    // stand-ins for the two packages behind shadcn's lib/utils
    const fake = async (name: string, code: string) => {
      await fsp.mkdir(path.join(nm, name), { recursive: true });
      await fsp.writeFile(
        path.join(nm, name, "package.json"),
        JSON.stringify({ name, version: "1.0.0", main: "index.js" }),
      );
      await fsp.writeFile(path.join(nm, name, "index.js"), code);
    };
    await fake("clsx", "exports.clsx = (a) => a.flat(Infinity).filter(Boolean).join(' ');");
    await fake("tailwind-merge", "exports.twMerge = (s) => 'fixture-merged ' + s;");
    manifests.push(JSON.parse(await fsp.readFile(path.join(dir, "package.json"), "utf8")));
  };
});
afterAll(async () => {
  await db.closeDb();
  await fsp.rm(tmp, { recursive: true, force: true });
});

const BADGE = `import { cn } from "@/lib/utils";
import { greet } from "fixture-greeting";

export function Badge({ name, className }: { name: string; className?: string }) {
  return <span className={cn("inline-flex rounded-lg px-3 py-1 text-4xl font-medium", className)}>{greet(name)}</span>;
}
`;
const DEMO = `import { Badge } from "@/components/ui/badge";

export default function BadgeDemo() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <Badge name="PIVOT" className="bg-primary text-primary-foreground" />
    </div>
  );
}
`;
const UTILS = `export function cn(...c: (string | undefined)[]) {
  return c.filter(Boolean).join(" ");
}
`;

let nextId = 81000;
const save = async (over: Record<string, unknown> = {}) =>
  (
    await comps.saveComponent({
      provider: "21st",
      providerId: ++nextId,
      name: "Badge",
      pageUrl: `https://21st.dev/@tester/components/badge-${nextId}`,
      author: { username: "tester" },
      licence: { spdx: "MIT", source: "component_page" },
      files: [
        { path: "components/ui/badge.tsx", role: "component", language: "tsx", code: BADGE },
        { path: "demo.tsx", role: "demo", language: "tsx", code: DEMO },
        { path: "lib/utils.ts", role: "support", language: "ts", code: UTILS },
      ],
      npmDependencies: [{ name: "fixture-greeting", version: "^1.0.0" }],
      status: "built",
      ...over,
    })
  ).resource;

const previewOf = async (id: string) =>
  ((await resources.getResource(id))!.meta.component as { preview?: Record<string, unknown> }).preview;

describe("building a preview", () => {
  it("bundles the demo, its support files and npm packages with Tailwind into one HTML file, then cleans up", async () => {
    const r = await save();
    const started = await build.startComponentPreviewBuild(r.id);
    expect(started.status).toBe("building");
    expect(await previewOf(r.id)).toMatchObject({ status: "building" });
    await started.done;
    const p = await previewOf(r.id);
    expect(p).toMatchObject({ status: "ready", sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
    const asset = (await preview.findPreviewAsset(p!.sha256 as string))!;
    const html = fs.readFileSync(path.join(tmp, "data", asset.storagePath), "utf8");
    expect(html).toMatch(/^<!doctype html>/);
    expect(html).not.toMatch(/<script[^>]+src=/); // everything inline
    expect(html).not.toMatch(/<link[^>]+href=/);
    expect(html).toContain(".text-4xl"); // Tailwind compiled from the classes in the files
    expect(html).toContain("--primary:"); // shadcn's theme variables
    expect(html).toContain("Hello, "); // the npm dependency was bundled
    expect(html).toContain("21st-preview-ready");
    // the build folder is removed after the build
    expect(fs.existsSync(installs.at(-1)!)).toBe(false);
  });

  it("checks the build against 21st's image and keeps both pictures, which follow the latest build (added 2026-12-09)", async () => {
    const png = (v: number) =>
      sharp({ create: { width: 8, height: 6, channels: 3, background: { r: v, g: v, b: v } } })
        .png()
        .toBuffer();
    const fetched: (string | undefined)[] = [];
    const [first, second, ref] = [await png(10), await png(20), await png(200)];
    let shot = first;
    build.buildDeps.checkPage = async () => ({ errors: [], blocked: [], empty: false, score: 0.8, shot });
    build.buildDeps.referenceImage = async (url) => (fetched.push(url), { reference: ref });
    try {
      const r = await save({ previewImageUrl: "https://cdn.21st.dev/tester/badge/preview.png" });
      await (
        await build.startComponentPreviewBuild(r.id)
      ).done;
      expect(fetched).toEqual(["https://cdn.21st.dev/tester/badge/preview.png"]);
      const p = (await previewOf(r.id))!;
      const f = p.fidelity as { verdict: string; score: number; images: { pivot: string; reference: string } };
      expect(f).toMatchObject({ verdict: "clean", score: 0.8 });
      const roles = () =>
        resources
          .getResource(r.id)
          .then((d) => Object.fromEntries(d!.assets.map((a) => [a.id, { role: a.role, mime: a.mimeType }])));
      expect(await roles()).toMatchObject({
        [f.images.pivot]: { role: "preview-check", mime: "image/png" },
        [f.images.reference]: { role: "preview-reference", mime: "image/png" },
      });

      // a new build's screenshot replaces the old one; 21st's image, unchanged, stays
      shot = second;
      await (
        await build.startComponentPreviewBuild(r.id)
      ).done;
      const again = ((await previewOf(r.id))!.fidelity as typeof f).images;
      expect(again.pivot).not.toBe(f.images.pivot);
      expect(again.reference).toBe(f.images.reference);
      const now = await roles();
      expect(now[f.images.pivot]).toBeUndefined();
      expect(Object.values(now).filter((a) => a.role === "preview-check")).toHaveLength(1);

      // a failed build keeps the report and the pictures of the page still showing
      build.buildDeps.npmInstall = (async () => {
        throw new preview.PreviewError("Installing the npm packages failed: E404 fixture");
      }) as typeof build.buildDeps.npmInstall;
      try {
        await (
          await build.startComponentPreviewBuild(r.id)
        ).done;
      } finally {
        build.buildDeps.npmInstall = installStub;
      }
      expect(await previewOf(r.id)).toMatchObject({ status: "failed", fidelity: { images: again } });
      expect((await roles())[again.pivot]).toMatchObject({ role: "preview-check" });
    } finally {
      build.buildDeps.checkPage = async () => ({ errors: [], blocked: [], empty: false });
      build.buildDeps.referenceImage = async () => ({ note: "There is no 21st preview image to compare with." });
    }
  });

  it("supplies shadcn's lib/utils when a component imports it and didn't save it", async () => {
    const r = await save({
      files: [
        { path: "components/ui/badge.tsx", role: "component", language: "tsx", code: BADGE },
        { path: "demo.tsx", role: "demo", language: "tsx", code: DEMO },
      ],
    });
    const started = await build.startComponentPreviewBuild(r.id);
    await started.done;
    const p = await previewOf(r.id);
    expect(p).toMatchObject({ status: "ready" });
    expect(manifests.at(-1)!.dependencies).toMatchObject({ clsx: "^2", "tailwind-merge": "^3" });
    const asset = (await preview.findPreviewAsset(p!.sha256 as string))!;
    const html = fs.readFileSync(path.join(tmp, "data", asset.storagePath), "utf8");
    expect(html).toContain("fixture-merged "); // cn() went through clsx and tailwind-merge
  });

  it("centres a component on the page, with room around it when it was saved without a demo", async () => {
    const html = async (id: string) => {
      const p = (await previewOf(id))!;
      const asset = (await preview.findPreviewAsset(p.sha256 as string))!;
      return fs.readFileSync(path.join(tmp, "data", asset.storagePath), "utf8");
    };
    const alone = await save({
      files: [{ path: "components/ui/badge.tsx", role: "component", language: "tsx", code: BADGE }],
    });
    await (
      await build.startComponentPreviewBuild(alone.id)
    ).done;
    expect(await html(alone.id)).toContain('justifyContent:"center"');
    expect(await html(alone.id)).toContain("<style data-pivot-centre>");
    const withDemo = await save();
    await (
      await build.startComponentPreviewBuild(withDemo.id)
    ).done;
    expect(await html(withDemo.id)).not.toContain('justifyContent:"center"');
    expect(await html(withDemo.id)).toContain("<style data-pivot-centre>");
  });

  it("installs the packages the code imports when the saved list leaves them out", async () => {
    const r = await save({ npmDependencies: [] });
    await (
      await build.startComponentPreviewBuild(r.id)
    ).done;
    expect(await previewOf(r.id)).toMatchObject({ status: "ready" });
    expect(manifests.at(-1)!.dependencies).toMatchObject({ "fixture-greeting": "latest" });
  });

  it("keeps the component's own lib/utils when it saved one", async () => {
    const r = await save();
    await (
      await build.startComponentPreviewBuild(r.id)
    ).done;
    expect(await previewOf(r.id)).toMatchObject({ status: "ready" });
    expect(manifests.at(-1)!.dependencies).not.toHaveProperty("clsx");
  });

  it("keeps a failed build's error, and the last good preview", async () => {
    // the demo imports a project file that wasn't saved (only lib/utils is supplied by the build)
    const r = await save({
      files: [
        { path: "components/ui/badge.tsx", role: "component", language: "tsx", code: BADGE },
        { path: "demo.tsx", role: "demo", language: "tsx", code: DEMO.replace("ui/badge", "ui/missing") },
        { path: "lib/utils.ts", role: "support", language: "ts", code: UTILS },
      ],
    });
    await (
      await build.startComponentPreviewBuild(r.id)
    ).done;
    const p = await previewOf(r.id);
    expect(p).toMatchObject({ status: "failed" });
    // (updated 2026-11-30) PIVOT names the unsaved file before bundling, and spends no build on it
    expect(p!.error).toMatch(/@\/components\/ui\/missing \(imported by demo\.tsx\).*save it as a support file/is);
    expect(p!.sha256).toBeUndefined();

    const ok = await save();
    await (
      await build.startComponentPreviewBuild(ok.id)
    ).done;
    const good = (await previewOf(ok.id))!.sha256;
    build.buildDeps.npmInstall = (async () => {
      throw new preview.PreviewError("Installing the npm packages failed: E404 fixture");
    }) as typeof build.buildDeps.npmInstall;
    try {
      await (
        await build.startComponentPreviewBuild(ok.id)
      ).done;
    } finally {
      build.buildDeps.npmInstall = installStub;
    }
    expect(await previewOf(ok.id)).toMatchObject({
      status: "failed",
      sha256: good,
      error: expect.stringMatching(/E404/),
    });
  });

  it("never builds a rejected component, and builds one at a time, the rest waiting their turn", async () => {
    const rejected = await save({ review: { verdict: "rejected", notes: "Runs fetched code." } });
    await expect(build.startComponentPreviewBuild(rejected.id)).rejects.toThrow(/rejected/);
    const a = await save();
    const b = await save();
    let running = 0;
    let most = 0;
    build.buildDeps.npmInstall = async (dir: string) => {
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 30));
      try {
        await installStub(dir);
      } finally {
        running--;
      }
    };
    try {
      const first = await build.startComponentPreviewBuild(a.id);
      const second = await build.startComponentPreviewBuild(b.id);
      expect(second.status).toBe("building");
      expect(build.isBuilding(b.id)).toBe(true);
      await Promise.all([first.done, second.done]);
    } finally {
      build.buildDeps.npmInstall = installStub;
    }
    expect(most).toBe(1);
    expect(await previewOf(a.id)).toMatchObject({ status: "ready", runner: "local" });
    expect(await previewOf(b.id)).toMatchObject({ status: "ready", runner: "local" });
    expect(build.isBuilding()).toBe(false);
    const ref = await resources.createResource({ type: "reference", title: "R", sourceUrl: "https://a.dev" });
    await expect(build.startComponentPreviewBuild(ref.id)).rejects.toThrow(/No such component/);
  });

  it("takes class candidates from every file, and compiles only Tailwind's own stylesheets", async () => {
    expect(build.candidatesOf([{ code: '<div className="p-4 dark:bg-red-500 md:flex">' }])).toEqual(
      expect.arrayContaining(["p-4", "dark:bg-red-500", "md:flex"]),
    );
    const css = await build.tailwindCss(["p-4", "dark:bg-red-500"]);
    expect(css).toContain(".p-4");
    expect(css).toContain(".dark\\:bg-red-500");
  });

  it("keeps arbitrary values and variants whole, with their parentheses, commas, = and >", async () => {
    const code = [
      "<div className={`isolate grid grid-cols-[auto_minmax(0,1fr)] ${className}`}>",
      '<ul className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">',
      "<button className={cn('data-[state=open]:bg-muted [&>svg]:size-5', a)} />",
      '<p className="bg-(color:--brand) rounded-(--radius-card) active:scale-(--press)">',
      "const x = buttonRefs.current[ids[next]!]?.focus();",
    ].join("\n");
    const candidates = build.candidatesOf([{ code }]);
    const classes = [
      "grid-cols-[auto_minmax(0,1fr)]",
      "grid-cols-[repeat(auto-fit,minmax(150px,1fr))]",
      "data-[state=open]:bg-muted",
      "[&>svg]:size-5",
      "bg-(color:--brand)",
      "rounded-(--radius-card)",
      "active:scale-(--press)",
    ];
    expect(candidates).toEqual(expect.arrayContaining([...classes, "isolate", "gap-2"]));
    const css = await build.tailwindCss(candidates);
    expect(css).toContain("grid-template-columns: auto minmax(0,1fr)");
    expect(css).toContain("grid-template-columns: repeat(auto-fit,minmax(150px,1fr))");
    expect(css).toContain(".data-\\[state\\=open\\]\\:bg-muted");
    expect(css).toContain(".\\[\\&\\>svg\\]\\:size-5");
    expect(css).toContain("background-color: var(--brand)");
    expect(css).toContain("border-radius: var(--radius-card)");
  });

  it("styles shadcn's chart and sidebar colours, light and dark", async () => {
    const css = await build.tailwindCss([
      "bg-chart-2",
      "bg-sidebar",
      "text-sidebar-foreground",
      "border-sidebar-border",
    ]);
    for (const cls of [".bg-chart-2", ".bg-sidebar", ".text-sidebar-foreground", ".border-sidebar-border"]) {
      expect(css).toContain(cls);
    }
    expect(css).toMatch(/:root\s*\{[^}]*--chart-2:/);
    expect(css).toMatch(/\.dark\s*\{[^}]*--sidebar:/);
  });

  it("styles shadcn's enter and exit animations (tw-animate-css), and builds without it when it isn't installed", async () => {
    const classes = ["animate-in", "fade-in-0", "zoom-in-95", "slide-in-from-top-2", "data-[state=closed]:animate-out"];
    const css = await build.tailwindCss(classes);
    expect(css).toContain(".animate-in");
    expect(css).toContain(".fade-in-0");
    expect(css).toContain(".zoom-in-95");
    expect(css).toContain(".slide-in-from-top-2");
    expect(css).toContain(".data-\\[state\\=closed\\]\\:animate-out");
    expect(css).toMatch(/@keyframes enter/);
    // the stylesheet is found by path from the server's folder, its own node_modules first (the package exports only
    // a `style` condition, which require can't resolve)
    expect(build.twAnimateFile()).toMatch(/tw-animate-css[\\/]dist[\\/]tw-animate\.css$/);
    const dir = await fsp.mkdtemp(path.join(os.tmpdir(), "tw-animate-"));
    try {
      const file = path.join(dir, "node_modules", "tw-animate-css", "dist", "tw-animate.css");
      await fsp.mkdir(path.dirname(file), { recursive: true });
      await fsp.writeFile(file, "");
      expect(build.twAnimateFile(dir)).toBe(file);
    } finally {
      await fsp.rm(dir, { recursive: true, force: true });
    }
  });
});

describe("building after a save (SPEC §1 #38, updated 2026-11-28)", () => {
  it("builds a component whose saved code has no build yet, once per code, and never a rejected one", async () => {
    const r = await save();
    expect(await build.autoBuildComponent(r.id)).toBe("started");
    await waitIdle(r.id);
    expect(await previewOf(r.id)).toMatchObject({ status: "ready", runner: "local" });
    // the same code again: nothing to do
    expect(await build.autoBuildComponent(r.id)).toBe("skipped");
    // new code: a new build
    await comps.saveComponent({
      provider: "21st",
      providerId: nextId,
      name: "Badge",
      pageUrl: `https://21st.dev/@tester/components/badge-${nextId}`,
      author: { username: "tester" },
      licence: { spdx: "MIT", source: "component_page" },
      files: [
        { path: "components/ui/badge.tsx", role: "component", language: "tsx", code: BADGE.replace("px-3", "px-4") },
        { path: "demo.tsx", role: "demo", language: "tsx", code: DEMO },
        { path: "lib/utils.ts", role: "support", language: "ts", code: UTILS },
      ],
      npmDependencies: [{ name: "fixture-greeting", version: "^1.0.0" }],
      status: "built",
      replaceCode: true,
    });
    expect(await build.autoBuildComponent(r.id)).toBe("started");
    await waitIdle(r.id);
    const p = (await previewOf(r.id))!;
    const now = (await resources.getResource(r.id))!.meta.component as { codeSha256: string };
    expect(p).toMatchObject({ status: "ready", builtFrom: now.codeSha256 });

    const rejected = await save({ review: { verdict: "rejected", notes: "Runs fetched code." } });
    expect(await build.autoBuildComponent(rejected.id)).toBe("skipped");
    expect(await previewOf(rejected.id)).toBeUndefined();
  });
});

describe("a component that imports files it doesn't hold (added 2026-11-30)", () => {
  it("fails at once with their names, then builds when a save brings them", async () => {
    const card = BADGE.replace(
      'import { greet } from "fixture-greeting";',
      'import { greet } from "@/components/ui/greet";',
    );
    const files = [
      { path: "components/ui/badge.tsx", role: "component", language: "tsx", code: card },
      { path: "demo.tsx", role: "demo", language: "tsx", code: DEMO },
    ];
    const r = await save({ files, npmDependencies: [] });
    expect(await build.autoBuildComponent(r.id)).toBe("skipped");
    expect(build.isBuilding(r.id)).toBe(false);
    const failed = (await previewOf(r.id))!;
    expect(failed).toMatchObject({ status: "failed" });
    expect(failed.error).toContain("@/components/ui/greet (imported by components/ui/badge.tsx)");
    expect(failed.error).toContain("save_component");
    // Build preview says the same, and spends no build
    expect(await build.startComponentPreviewBuild(r.id)).toMatchObject({ status: "failed" });
    // the same files again: nothing new to try
    expect(await build.autoBuildComponent(r.id)).toBe("skipped");

    // a save with the same code that adds the support file builds it (support files aren't in codeSha256)
    const again = await comps.saveComponent({
      provider: "21st",
      providerId: (r.meta.component as { providerId: number }).providerId,
      name: "Badge",
      pageUrl: (r.meta.component as { pageUrl: string }).pageUrl,
      author: { username: "tester" },
      licence: { spdx: "MIT", source: "component_page" },
      files: [
        ...files,
        {
          path: "components/ui/greet.ts",
          role: "support",
          language: "ts",
          code: "export const greet = (n: string) => `Hello, ${n}`;",
        },
      ],
      status: "built",
    });
    expect(again.outcome).toBe("updated");
    expect(await build.autoBuildComponent(r.id)).toBe("started");
    await waitIdle(r.id);
    const ready = (await previewOf(r.id))!;
    expect(ready).toMatchObject({ status: "ready" });
    expect(ready.inputs).toEqual(expect.any(String));
    expect(ready.inputs).not.toBe(failed.inputs);
    expect(await build.autoBuildComponent(r.id)).toBe("skipped");
  });
});

describe("a component's CSS variables (added 2026-11-30)", () => {
  it("puts the registry's cssVars on the page, and a save that adds them builds again", async () => {
    const demo = DEMO.replace('className="flex', 'style={{ padding: "var(--space-24)" }} className="flex');
    const files = [
      { path: "components/ui/badge.tsx", role: "component", language: "tsx", code: BADGE },
      { path: "demo.tsx", role: "demo", language: "tsx", code: demo },
      { path: "lib/utils.ts", role: "support", language: "ts", code: UTILS },
    ];
    const r = await save({ files });
    await (
      await build.startComponentPreviewBuild(r.id)
    ).done;
    const before = (await previewOf(r.id))!;
    expect(before).toMatchObject({ status: "ready" });

    const again = await comps.saveComponent({
      provider: "21st",
      providerId: (r.meta.component as { providerId: number }).providerId,
      name: "Badge",
      pageUrl: (r.meta.component as { pageUrl: string }).pageUrl,
      author: { username: "tester" },
      licence: { spdx: "MIT", source: "component_page" },
      files,
      cssVars: {
        light: { "space-24": "6rem", "--surface-x": "oklch(97.8% 0 0)" },
        dark: { "--surface-x": "oklch(20% 0 0)" },
      },
      status: "built",
    });
    expect(again.outcome).toBe("updated");
    expect((again.resource.meta.component as { cssVars?: unknown }).cssVars).toEqual({
      light: { "--space-24": "6rem", "--surface-x": "oklch(97.8% 0 0)" },
      dark: { "--surface-x": "oklch(20% 0 0)" },
    });
    expect(await build.autoBuildComponent(r.id)).toBe("started");
    await waitIdle(r.id);
    const p = (await previewOf(r.id))!;
    expect(p).toMatchObject({ status: "ready" });
    expect(p.inputs).not.toBe(before.inputs);
    const asset = (await preview.findPreviewAsset(p.sha256 as string))!;
    const html = fs.readFileSync(path.join(tmp, "data", asset.storagePath), "utf8");
    expect(html).toMatch(/:root\s*\{[^}]*--space-24:\s*6rem/);
    expect(html).toMatch(/\.dark\s*\{[^}]*--surface-x:\s*oklch\(20% 0 0\)/);
    expect(html).toContain("Hello, "); // the demo still renders through the entry that imports the variables
    expect(await build.autoBuildComponent(r.id)).toBe("skipped");
  });

  it("compiles 21st's global stylesheet with the page: its theme names, variables and keyframes (added 2026-12-24)", async () => {
    const demo = DEMO.replace('className="flex', 'className="bg-brand flex');
    const files = [
      { path: "components/ui/badge.tsx", role: "component", language: "tsx", code: BADGE },
      { path: "demo.tsx", role: "demo", language: "tsx", code: demo },
      { path: "lib/utils.ts", role: "support", language: "ts", code: UTILS },
    ];
    const page = async (globalCss: string) => {
      const r = await save({ files, globalCss });
      await (
        await build.startComponentPreviewBuild(r.id)
      ).done;
      const p = (await previewOf(r.id))!;
      expect(p).toMatchObject({ status: "ready" });
      const asset = (await preview.findPreviewAsset(p.sha256 as string))!;
      return fs.readFileSync(path.join(tmp, "data", asset.storagePath), "utf8");
    };
    const theme = "@theme inline { --color-brand: var(--brand); }\n:root { --brand: oklch(61% 0.2 30); }";
    const html = await page(
      `@import url("https://fonts.example.com/css2?family=X:wght@400;700");\n@import "tailwindcss";\n@plugin "p";\n${theme}\n@keyframes orbit-x { to { rotate: 1turn; } }`,
    );
    expect(html).toMatch(/\.bg-brand\s*\{[^}]*var\(--brand\)/);
    expect(html).toMatch(/oklch\(61% 0?\.2 30\)/);
    expect(html).toContain("@keyframes orbit-x");
    expect(html).not.toContain("fonts.example.com");
    // one Tailwind can't compile never stops the preview, which still has the variables
    const without = await page(`${theme}\n.x { @apply no-such-utility-anywhere; }`);
    expect(without).toMatch(/oklch\(61% 0?\.2 30\)/);
  });

  it("refuses a value that would end the declaration or load something", async () => {
    for (const bad of ["red; } body { display: none", "url(https://example.com/x.png)", "a</style>"]) {
      await expect(save({ cssVars: { light: { "--x": bad } } })).rejects.toThrow();
    }
  });
});

async function waitIdle(id: string) {
  for (let i = 0; i < 400 && build.isBuilding(id); i++) await new Promise((r) => setTimeout(r, 25));
  expect(build.isBuilding(id)).toBe(false);
}

let installStub: typeof build.buildDeps.npmInstall;
beforeAll(() => {
  installStub = build.buildDeps.npmInstall;
});

// ---- the real npm: install scripts never run --------------------------------------------------------------------

const hasNpm = (() => {
  try {
    return require("node:child_process").spawnSync("npm", ["--version"]).status === 0;
  } catch {
    return false;
  }
})();

describe.skipIf(!hasNpm)("npm install in a build folder", () => {
  it("never runs a package's install scripts", async () => {
    const dir = await fsp.mkdtemp(path.join(os.tmpdir(), "pivot-npm-"));
    const marker = path.join(dir, "SCRIPT-RAN");
    try {
      await fsp.mkdir(path.join(dir, "evil"));
      await fsp.writeFile(
        path.join(dir, "evil", "package.json"),
        JSON.stringify({
          name: "evil",
          version: "1.0.0",
          scripts: {
            preinstall: `node -e "require('fs').writeFileSync(${JSON.stringify(marker)}, 'pre')"`,
            install: `node -e "require('fs').writeFileSync(${JSON.stringify(marker)}, 'install')"`,
            postinstall: `node -e "require('fs').writeFileSync(${JSON.stringify(marker)}, 'post')"`,
          },
        }),
      );
      await fsp.writeFile(
        path.join(dir, "package.json"),
        JSON.stringify({ name: "t", private: true, dependencies: { evil: "file:./evil" } }),
      );
      await fsp.writeFile(path.join(dir, ".npmrc"), "ignore-scripts=true\n");
      await build.runNpmInstall(dir, 60_000);
      expect(fs.existsSync(path.join(dir, "node_modules", "evil", "package.json"))).toBe(true);
      expect(fs.existsSync(marker)).toBe(false);
    } finally {
      await fsp.rm(dir, { recursive: true, force: true });
    }
  }, 90_000);
});

// ---- the built page runs in Chromium, offline, from the preview origin -----------------------------------------

const { playwrightStatus, closeCaptureBrowser } = await import("../src/capture");
const browser = await playwrightStatus();

const freePort = () =>
  new Promise<number>((resolve) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const p = (s.address() as net.AddressInfo).port;
      s.close(() => resolve(p));
    });
  });

describe.skipIf(!browser.installed)("the built preview in Chromium", () => {
  afterAll(() => closeCaptureBrowser());
  it("renders the demo with its Tailwind styles and the dark theme, with no network", async () => {
    const r = await save();
    await (
      await build.startComponentPreviewBuild(r.id)
    ).done;
    const sha = (await previewOf(r.id))!.sha256 as string;
    const port = await freePort();
    const srv: http.Server = server.createPreviewServer({ port, appPort: port - 1 });
    await new Promise<void>((ok) => srv.listen(port, "127.0.0.1", ok));
    const { chromium } = await import("playwright");
    const b = await chromium.launch();
    try {
      const page = await b.newPage();
      const outside: string[] = [];
      page.on("request", (req) => {
        if (!req.url().startsWith(`http://127.0.0.1:${port}/`) && !req.url().startsWith("data:"))
          outside.push(req.url());
      });
      await page.goto(`http://127.0.0.1:${port}/p/${sha}.html?theme=dark`);
      await page.waitForSelector("text=Hello, PIVOT");
      const s = await page.evaluate(() => {
        const el = [...document.querySelectorAll("span")].find((x) => x.textContent === "Hello, PIVOT")!;
        const cs = getComputedStyle(el);
        return { size: cs.fontSize, weight: cs.fontWeight, dark: document.documentElement.classList.contains("dark") };
      });
      expect(s).toEqual({ size: "36px", weight: "500", dark: true });
      await page.goto(`http://127.0.0.1:${port}/p/${sha}.html?theme=light`);
      await page.waitForSelector("text=Hello, PIVOT");
      expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(false);
      expect(outside).toEqual([]);
    } finally {
      await b.close();
      await new Promise<void>((ok) => srv.close(() => ok()));
    }
  }, 60_000);
});
