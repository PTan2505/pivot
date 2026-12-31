// Prepares one of the owner's saved designs for the public library, on this computer (docs/hosted-library-requirements.md
// §8): frozen, put together as a project of its own, locked, installed, built without a network, tried in a closed frame,
// checked, pictured, described, its licences collected, and sealed. Nothing is sent anywhere: a draft is a row in
// `library_drafts` and its files in the blob store under `library/<id>/`.
//
// The first step that fails stops it, with the file and the reason. The design itself is only read.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { and, desc, eq, inArray, lt } from "drizzle-orm";
import sharp from "sharp";
import { z } from "zod";
import { getAsset, readAssetBytes } from "./assets";
import { MAX_PAGE_BYTES, MAX_PAGE_MB } from "./build-page";
import { findSecretLine, refusedFileReason } from "./code-files";
import { dataDir } from "./config";
import { allFiles, designSource, slugOf } from "./copy-code";
import { getDb } from "./db/client";
import { appSettings, designCandidates, designSnapshots, libraryDrafts, resources } from "./db/schema";
import {
  DESCRIPTION_MAX,
  fieldGaps,
  LIBRARY_COLOURS,
  LIBRARY_KINDS,
  LIBRARY_PARTS,
  LIBRARY_STYLES,
  LIBRARY_TYPES,
  LibraryError,
  libraryPrompt,
  madeWithOf,
  markFile,
  proposeFields,
  sealText,
  swatchesOf,
  type LibraryFields,
  type LibraryManifest,
  type LibraryPart,
  type LibraryReport,
  type LibraryStep,
} from "./library-fields";
import { tryPreview, type FrameReport } from "./library-frame";
import { FONT_FILE, fontLicence, packageLicences, thirdPartyNotice, type FontLicence } from "./licences";
import { findMyDesign } from "./my-designs";
import { getResourcesByIds } from "./resources";
import { projectFiles, standaloneLine, standaloneOf } from "./standalone";
import { storeFor, writeStore, type StorageKind } from "./storage";
import type { ComponentMeta, MyDesignMeta } from "./types";
import { zipFiles } from "./zip";

/** A step's own "no": its message is the reason the owner reads. */
class Refused extends Error {
  constructor(readonly reasons: string[]) {
    super(reasons.join(" "));
  }
}

export { LibraryError };

type Row = typeof libraryDrafts.$inferSelect;
type Files = Map<string, Buffer>;

export interface LibraryDraftDTO {
  id: string;
  designId: string;
  name: string;
  status: "preparing" | "ready" | "refused";
  step: LibraryStep;
  fields: LibraryFields;
  /** What the owner still has to fill in. */
  gaps: string[];
  prompt: string;
  promptEdited: boolean;
  report: LibraryReport;
  manifest: LibraryManifest | null;
  createdAt: string;
  updatedAt: string;
}

const DAYS_KEPT = 30;
const REGISTRY = "https://registry.npmjs.org/";
const MINUTE = 60_000;
const sha = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");
const key = (id: string, part: string) => `library/${id}/${part}`;

// drafts being prepared by this process; on globalThis so a module reload (dev server) doesn't forget one
const running: Set<string> = ((globalThis as { __pivotLibraryDrafts?: Set<string> }).__pivotLibraryDrafts ??=
  new Set());

// ---- the owner's settings for the library ------------------------------------------------------------------------------

export interface LibrarySettings {
  /** LICENSE.md, the owner's own text. It isn't in PIVOT's repository. */
  licence: string;
  /** Names that shouldn't be in an item: companies, clients, projects. A draft that holds one is warned about. */
  privateNames: string[];
}

const librarySettings = z.object({
  licence: z.string().max(40_000).optional(),
  privateNames: z.array(z.string().trim().min(2).max(100)).max(200).optional(),
});

export async function getLibrarySettings(): Promise<LibrarySettings> {
  const db = await getDb();
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, "library")).limit(1);
  const v = librarySettings.safeParse(row?.value ?? {}).data;
  return { licence: v?.licence ?? "", privateNames: v?.privateNames ?? [] };
}

export async function saveLibrarySettings(raw: unknown): Promise<LibrarySettings> {
  const next = { ...(await getLibrarySettings()), ...librarySettings.parse(raw) };
  const db = await getDb();
  await db
    .insert(appSettings)
    .values({ key: "library", value: { ...next } })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: { ...next }, updatedAt: new Date() } });
  return next;
}

// ---- running a program ---------------------------------------------------------------------------------------------------

interface Ran {
  code: number;
  out: string;
}

/** Runs a program with an environment of its own: none of the owner's tokens, npm settings or home folder. */
function run(cmd: string, args: string[], opts: { cwd: string; ms: number; env?: Record<string, string> }) {
  return new Promise<Ran>((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: opts.cwd,
      env: { PATH: process.env.PATH ?? "", ...opts.env } as unknown as NodeJS.ProcessEnv,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    const add = (d: Buffer) => (out = (out + d).slice(-400_000));
    child.stdout.on("data", add);
    child.stderr.on("data", add);
    const timer = setTimeout(() => child.kill("SIGKILL"), opts.ms);
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(new Error(`${path.basename(cmd)} couldn't start (${e.message}).`));
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (signal) reject(new Error(`${path.basename(cmd)} took longer than ${Math.round(opts.ms / MINUTE)} minutes.`));
      else resolve({ code: code ?? 1, out });
    });
  });
}

const tail = (out: string, lines = 6) => out.trim().split("\n").slice(-lines).join("\n").slice(-900);

/** npm with the folder's own empty settings: the public registry only, no install scripts. */
async function npm(dir: string, args: string[], ms = 4 * MINUTE): Promise<Ran> {
  const home = path.join(dir, "..", "home");
  await fs.mkdir(home, { recursive: true });
  await fs.writeFile(path.join(home, "user"), "");
  await fs.writeFile(path.join(home, "global"), "");
  return run(process.platform === "win32" ? "npm.cmd" : "npm", [...args, "--ignore-scripts", "--no-fund"], {
    cwd: dir,
    ms,
    env: {
      HOME: home,
      npm_config_userconfig: path.join(home, "user"),
      npm_config_globalconfig: path.join(home, "global"),
      npm_config_cache: path.join(home, "cache"),
      npm_config_registry: REGISTRY,
      npm_config_ignore_scripts: "true",
      npm_config_update_notifier: "false",
    },
  });
}

/** How this computer runs a program without a network, or null when it can't. */
async function offlineWrapper(): Promise<string[] | null> {
  const works = (w: string[]) =>
    run(w[0], [...w.slice(1), process.execPath, "-e", "0"], { cwd: os.tmpdir(), ms: MINUTE }).then(
      (r) => r.code === 0,
      () => false,
    );
  const wrapper =
    process.platform === "darwin"
      ? ["/usr/bin/sandbox-exec", "-p", "(version 1)(allow default)(deny network*)"]
      : process.platform === "linux"
        ? ["unshare", "--user", "--map-root-user", "--net"]
        : null;
  return wrapper && (await works(wrapper)) ? wrapper : null;
}

/** The mockup check, which lives with the design skill in a PIVOT checkout (PIVOT_MOCKUP_CHECK overrides it). */
export function mockupCheckScript(from = process.cwd()): string | null {
  if (process.env.PIVOT_MOCKUP_CHECK) return process.env.PIVOT_MOCKUP_CHECK;
  for (let dir = path.resolve(/*turbopackIgnore: true*/ from); ; dir = path.dirname(dir)) {
    const p = path.join(dir, "plugin/skills/design/scripts/mockup-check.mjs");
    if (existsSync(/*turbopackIgnore: true*/ p)) return p;
    if (path.dirname(dir) === dir) return null;
  }
}

type Finding = { level: string; rule: string; what: string };

/** The slow steps outside PIVOT, so a test can stand one in. */
export const draftDeps = {
  workDir: () => path.join(dataDir(), "library-builds"),
  /** Writes package-lock.json for the package.json in `dir`. */
  lock: (dir: string) => npm(dir, ["install", "--package-lock-only", "--no-audit"]),
  install: (dir: string) => npm(dir, ["ci", "--no-audit"]),
  audit: (dir: string) => npm(dir, ["audit", "--omit=dev", "--json"], MINUTE),
  offlineWrapper,
  mockupCheckScript: () => mockupCheckScript(),
  tryPreview: (html: string, title: string): Promise<FrameReport> => tryPreview(html, title),
  mockupCheck: async (dir: string): Promise<Finding[]> => {
    const script = mockupCheckScript();
    if (!script) throw new Refused(["The mockup check isn't here."]);
    const page = path.join(dir, "preview.html");
    const ran = await run(process.execPath, [script, page, "--interactive", "--out", path.join(dir, "check")], {
      cwd: dir,
      ms: 12 * MINUTE,
      env: { HOME: process.env.HOME ?? "" },
    });
    if (ran.code > 1) throw new Refused([`The mockup check couldn't run: ${tail(ran.out, 3)}`]);
    return JSON.parse(await fs.readFile(`${page}.check.json`, "utf8")).findings;
  },
};

// ---- what may not be inside ------------------------------------------------------------------------------------------------

const HERE: [RegExp, string][] = [
  [/(?:\/Users|\/home)\/[\w.-]+\//, "a folder of this computer"],
  [/[A-Za-z]:\\+Users\\+/, "a folder of this computer"],
  [/\/private\/(?:tmp|var)\//, "a folder of this computer"],
  [/\bfile:\/\/\//, "a file address"],
  [
    /\b(?:localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}):\d{2,5}\b/,
    "an address of this computer or its network",
  ],
];

const isText = (p: string) => /\.(tsx?|jsx?|mjs|cjs|css|html?|json|md|txt|svg)$/i.test(p);
const lineOf = (text: string, at: number) => text.slice(0, at).split("\n").length;

/** Keys, this computer's paths and addresses, and what a saved design knows about where it came from. */
function privateThings(texts: { path: string; text: string }[], source: MyDesignMeta["source"]): string[] {
  const out: string[] = [];
  const own = [source.folder, source.mockupId, ...(source.sessionIds ?? [])].filter((s): s is string => !!s);
  for (const { path: p, text } of texts) {
    const secret = findSecretLine(text);
    if (secret) out.push(`${p} line ${secret} seems to hold a key or token.`);
    for (const [re, what] of HERE) {
      const at = text.search(re);
      if (at >= 0) out.push(`${p} line ${lineOf(text, at)} holds ${what}.`);
    }
    for (const s of own) if (text.includes(s)) out.push(`${p} names the folder or design session it was saved from.`);
  }
  return [...new Set(out)];
}

/** A file that is a saved 21st.dev component's, word for word. */
async function borrowedFiles(files: { path: string; code: string }[]): Promise<string[]> {
  const db = await getDb();
  const rows = await db.select().from(resources).where(eq(resources.type, "component"));
  const plain = (s: string) => s.replace(/\s+/g, "");
  const theirs = new Map<string, string>();
  for (const r of rows)
    for (const f of (r.meta?.component as ComponentMeta | undefined)?.files ?? [])
      if (plain(f.code).length > 300) theirs.set(sha(plain(f.code)), r.title);
  return files.flatMap((f) => {
    const from = theirs.get(sha(plain(f.code)));
    return from ? [`${f.path} is the same as the saved component "${from}", which isn't yours to pass on.`] : [];
  });
}

/** The references the design's sessions were drawn from. */
async function referencesOf(source: MyDesignMeta["source"]) {
  const ids = source.sessionIds ?? [];
  if (!ids.length) return [];
  const db = await getDb();
  const picked = await db
    .select()
    .from(designCandidates)
    .where(and(inArray(designCandidates.sessionId, ids), eq(designCandidates.selected, true)));
  const saved = await db.select().from(designSnapshots).where(inArray(designSnapshots.sessionId, ids));
  const out = new Map<string, { id: string | null; title: string; url: string | null }>();
  for (const c of picked) out.set(c.resourceId ?? c.url ?? c.id, { id: c.resourceId, title: c.title, url: c.url });
  for (const r of await getResourcesByIds([...new Set(saved.flatMap((s) => s.referenceIds))]))
    if (r.type === "reference") out.set(r.id, { id: r.id, title: r.title, url: r.sourceUrl });
  return [...out.values()];
}

// ---- the project ---------------------------------------------------------------------------------------------------------------

type Pkg = { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
type Lock = {
  packages: Record<string, Pkg & { version?: string; resolved?: string; dev?: boolean; optional?: boolean }>;
};

/** Every version in package.json as the lock file has it, in both files. */
export function pinned(pkg: Pkg, lock: Lock) {
  const pin = (deps?: Record<string, string>) =>
    deps &&
    Object.fromEntries(
      Object.keys(deps).map((n) => {
        const version = lock.packages[`node_modules/${n}`]?.version;
        if (!version) throw new Refused([`npm found no version of ${n}.`]);
        return [n, version];
      }),
    );
  const exact = { dependencies: pin(pkg.dependencies), devDependencies: pin(pkg.devDependencies) };
  const set = <T extends Pkg>(o: T): T => {
    const next = { ...o };
    for (const k of ["dependencies", "devDependencies"] as const) if (exact[k]) next[k] = exact[k];
    return next;
  };
  return { pkg: set(pkg), lock: { ...lock, packages: { ...lock.packages, "": set(lock.packages[""] ?? {}) } } };
}

const json = (v: unknown) => Buffer.from(`${JSON.stringify(v, null, 2)}\n`);

/** Vite's settings for the preview: the project's own, with everything in one script and one stylesheet. */
const ONE_FILE = (own: string) => `import own from "./${own}";
import { mergeConfig } from "vite";
export default mergeConfig(own, {
  logLevel: "error",
  build: {
    outDir: "preview-dist",
    assetsInlineLimit: () => true,
    cssCodeSplit: false,
    modulePreload: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
`;

/** The built page with its script and stylesheet inside it. */
async function oneFile(dir: string): Promise<string> {
  const found = (await fs.readdir(dir, { recursive: true, withFileTypes: true }))
    .filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join("/"));
  const page = found.find((f) => f.endsWith(".html"));
  if (!page) throw new Refused(["The build made no page."]);
  let html = await fs.readFile(path.join(dir, page), "utf8");
  const used = new Set([page]);
  const take = async (url: string) => {
    const p = url.replace(/^\.?\//, "").replace(/[?#].*$/, "");
    if (!found.includes(p)) throw new Refused([`The page asks for ${url}, which the build didn't make.`]);
    used.add(p);
    return fs.readFile(path.join(dir, p), "utf8");
  };
  for (const m of [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)]) {
    const css = (await take(m[1])).replace(/<\/style/gi, "<\\/style");
    html = html.replace(m[0], () => `<style>${css}</style>`);
  }
  for (const m of [...html.matchAll(/<script\b([^>]*)\ssrc="([^"]+)"([^>]*)><\/script>/g)]) {
    const js = (await take(m[2])).replace(/<\/script/gi, "<\\/script");
    const attrs = `${m[1]}${m[3]}`.replace(/\scrossorigin(="[^"]*")?/g, "");
    html = html.replace(m[0], () => `<script${attrs}>${js}</script>`);
  }
  const left = found.filter((f) => !used.has(f));
  if (left.length)
    throw new Refused([
      `The preview has to be one file, and these stay outside it: ${left.slice(0, 5).join(", ")}. Import them from the code instead of the public folder.`,
    ]);
  return html;
}

/** Fonts written into the code as data URLs, which carry a licence like any other. */
function inlineFonts(texts: { path: string; text: string }[]) {
  return texts.flatMap(({ path: p, text }) =>
    [...text.matchAll(/data:(?:font\/[\w-]+|application\/(?:x-)?font[\w-]*)[^,"')]*;base64,([A-Za-z0-9+/=]+)/g)].map(
      (m) => ({ path: p, data: Buffer.from(m[1], "base64") }),
    ),
  );
}

// ---- preparing -------------------------------------------------------------------------------------------------------------------

/** Freezes a design as a new draft and prepares it in the background. Answers at once; `finished` is for tests. */
export async function prepareDraft(raw: unknown): Promise<{ draft: LibraryDraftDTO; finished: Promise<void> }> {
  const design = await findMyDesign(raw);
  if (!design) throw new LibraryError("Only a design saved in My designs can go to the library, and none matches.");
  const d = design.meta.myDesign as MyDesignMeta;
  if (!draftDeps.mockupCheckScript())
    throw new LibraryError("Prepare drafts from a PIVOT checkout: the mockup check comes with its skills.");
  await sweepDrafts();
  const db = await getDb();
  const working = await db
    .select({ id: libraryDrafts.id })
    .from(libraryDrafts)
    .where(and(eq(libraryDrafts.designId, design.id), eq(libraryDrafts.status, "preparing")));
  if (working.some((w) => running.has(w.id))) throw new LibraryError(`"${design.title}" is already being prepared.`);
  const proposed = proposeFields({
    title: design.title,
    description: design.description,
    tags: design.tags,
    design: d,
  });
  const last = await lastReady(design.id);
  const fields = last ? withCorrections(proposed, last) : proposed;
  const [row] = await db
    .insert(libraryDrafts)
    .values({
      designId: design.id,
      name: slugOf(design.title) || design.id,
      designSha: d.codeSha256,
      fields,
      usage: d.usage,
      report: { steps: [], refused: [], warnings: [], waiting: [], proposed },
      storage: writeStore().kind,
    })
    .returning();
  running.add(row.id);
  const finished = prepare(row, d, last).finally(() => running.delete(row.id));
  return { draft: toDTO(row), finished };
}

/** The newest finished draft of a design, with what the owner corrected on it. */
async function lastReady(designId: string): Promise<Row | null> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(libraryDrafts)
    .where(and(eq(libraryDrafts.designId, designId), eq(libraryDrafts.status, "ready")))
    .orderBy(desc(libraryDrafts.createdAt))
    .limit(1);
  return row ?? null;
}

/** Today's proposal with the owner's corrections put back: preparing again must not undo them. */
function withCorrections(proposed: LibraryFields, last: Row): LibraryFields {
  const was = last.report.proposed;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const empty = (v: unknown) => !v || (Array.isArray(v) && !v.length);
  const kept = Object.entries(last.fields).filter(([k, v]) => {
    const name = k as keyof LibraryFields;
    // a draft from before proposals were kept can't tell what was corrected, so it only fills what is missing
    return was ? !same(v, was[name]) : empty(proposed[name]);
  });
  return { ...proposed, ...Object.fromEntries(kept) };
}

async function prepare(row: Row, d: MyDesignMeta, last: Row | null): Promise<void> {
  const db = await getDb();
  const report: LibraryReport = {
    steps: [],
    refused: [],
    warnings: [],
    waiting: [],
    proposed: row.report.proposed,
  };
  // the owner's own prompt holds as long as the design it speaks of is the same
  const own = !!last?.promptEdited && last.designSha === row.designSha;
  let at: LibraryStep = "freeze";
  const save = (set: Partial<typeof libraryDrafts.$inferInsert> = {}) =>
    db
      .update(libraryDrafts)
      .set({ report, step: at, updatedAt: new Date(), ...set })
      .where(eq(libraryDrafts.id, row.id));
  const step = async <T>(name: LibraryStep, fn: () => Promise<[T, string]>): Promise<T> => {
    at = name;
    await save();
    const from = Date.now();
    const [value, note] = await fn();
    report.steps.push({ step: name, note, ms: Date.now() - from });
    return value;
  };

  const work = path.join(draftDeps.workDir(), row.id);
  const dir = path.join(work, "project");
  const title = row.fields.name;
  const settings = await getLibrarySettings();
  try {
    const files = await step("freeze", async () => {
      const files: Files = new Map(d.files.map((f) => [f.path, Buffer.from(f.code, "utf8")]));
      if (d.shared?.gone || d.shared?.trashed) throw new Refused(["Its kit was deleted, so its files are missing."]);
      for (const a of d.assets) {
        const asset = await getAsset(a.assetId);
        const data = asset && (await readAssetBytes(asset));
        if (!data || sha(data) !== a.sha256) throw new Refused([`${a.path} is missing or was changed in the store.`]);
        files.set(a.path, data);
      }
      for (const p of files.keys()) {
        const why = refusedFileReason(p);
        if (why) throw new Refused([`${p} can't be passed on: ${why}.`]);
      }
      const bad = [
        ...privateThings(
          [
            ...[...files].filter(([p]) => isText(p)).map(([p, b]) => ({ path: p, text: b.toString("utf8") })),
            { path: "The usage notes", text: d.usage },
            { path: "The description", text: row.fields.description },
          ],
          d.source,
        ),
        ...(await borrowedFiles(d.files)),
      ];
      if (bad.length) throw new Refused(bad);
      report.references = await referencesOf(d.source);
      if (report.references.length)
        report.warnings.push(
          `It was drawn with ${report.references.map((r) => `"${r.title}"`).join(", ")} in view. Compare them before you publish.`,
        );
      if (d.shared) report.kit = { id: d.shared.id, name: d.shared.title };
      if (d.shared) report.waiting.push(`Its kit, "${d.shared.title}", has to be published first.`);
      return [files, `${files.size} files${d.shared ? `, with "${d.shared.title}"` : ""}`];
    });

    await step("assemble", async () => {
      const whole = standaloneOf(d);
      const made = projectFiles(title, row.name, d);
      if (!made) throw new Refused([standaloneLine(whole) || "Its demo page exports no component to show."]);
      for (const f of made) files.set(f.path, Buffer.from(f.code, "utf8"));
      await fs.rm(work, { recursive: true, force: true });
      for (const [p, data] of files) {
        const file = path.join(dir, p);
        if (!file.startsWith(dir + path.sep)) throw new Refused([`${p} points outside the project.`]);
        await fs.mkdir(path.dirname(file), { recursive: true });
        await fs.writeFile(file, data);
      }
      return [null, `${made.length} project files added`];
    });

    const lock = await step("lock", async () => {
      const ran = await draftDeps.lock(dir);
      if (ran.code) throw new Refused([`npm couldn't choose the versions: ${tail(ran.out)}`]);
      const read = async (f: string) => JSON.parse(await fs.readFile(path.join(dir, f), "utf8"));
      const exact = pinned(await read("package.json"), await read("package-lock.json"));
      const outside = Object.entries(exact.lock.packages).filter(([p, i]) => p && !i.resolved?.startsWith(REGISTRY));
      if (outside.length)
        throw new Refused([
          `Not from the npm registry: ${outside
            .slice(0, 3)
            .map(([p]) => p)
            .join(", ")}.`,
        ]);
      files.set("package.json", json(exact.pkg));
      files.set("package-lock.json", json(exact.lock));
      for (const p of ["package.json", "package-lock.json"]) await fs.writeFile(path.join(dir, p), files.get(p)!);
      return [exact.lock, `${Object.keys(exact.lock.packages).length - 1} packages, every version exact`];
    });

    await step("install", async () => {
      const ran = await draftDeps.install(dir);
      if (ran.code) throw new Refused([`npm ci failed: ${tail(ran.out)}`]);
      return [null, "npm ci in an empty folder, install scripts off"];
    });

    const offline = await draftDeps.offlineWrapper();
    const tool = (bin: string, args: string[]) => {
      const cmd = [...(offline ?? []), process.execPath, path.join("node_modules", bin), ...args];
      return run(cmd[0], cmd.slice(1), { cwd: dir, ms: 4 * MINUTE, env: { HOME: path.join(work, "home") } });
    };
    await step("build", async () => {
      const typed = files.has("tsconfig.json");
      const ran = await Promise.all([
        ...(typed ? [tool("typescript/bin/tsc", ["--noEmit"]).then((r) => ["The type check", r] as const)] : []),
        tool("vite/bin/vite.js", ["build"]).then((r) => ["The build", r] as const),
      ]);
      const failed = ran.filter(([, r]) => r.code);
      if (failed.length) throw new Refused(failed.map(([what, r]) => `${what} failed: ${tail(r.out)}`));
      if (!offline)
        report.warnings.push("This computer can't cut the network off while building, so that wasn't tried.");
      return [null, `${typed ? "type check and " : ""}build${offline ? ", without a network" : ""}`];
    });

    const html = await step("bundle", async () => {
      const own = [...files.keys()].find((p) => /^vite\.config\.[cm]?[jt]s$/.test(p));
      if (!own) throw new Refused(["It has no Vite settings to build the preview with."]);
      // beside the project's files on disk only: it isn't one of them
      await fs.writeFile(path.join(dir, "vite.preview.mjs"), ONE_FILE(own));
      const ran = await tool("vite/bin/vite.js", ["build", "--config", "vite.preview.mjs"]);
      if (ran.code) throw new Refused([`Building the preview failed: ${tail(ran.out)}`]);
      const html = await oneFile(path.join(dir, "preview-dist"));
      const size = Buffer.byteLength(html);
      if (size > MAX_PAGE_BYTES) throw new Refused([`The preview is over ${MAX_PAGE_MB} MB.`]);
      await fs.writeFile(path.join(work, "preview.html"), html);
      return [html, `one page, ${Math.round(size / 1000)} KB`];
    });

    const tried = await step("try", async () => {
      const t = await draftDeps.tryPreview(html, title);
      const bad = (["desktop", "phone"] as const).flatMap((w) => [
        ...t[w].errors.map((e) => `On a ${w}: ${e}`),
        ...t[w].outside.map((e) => `On a ${w} it reached outside its frame: ${e}`),
      ]);
      if (bad.length) throw new Refused(bad);
      report.areas = { desktop: t.desktop.areas, phone: t.phone.areas };
      for (const w of ["desktop", "phone"] as const)
        if (t[w].missed.length)
          report.warnings.push(
            `On a ${w} these areas weren't reached, so open them yourself: ${t[w].missed.join(", ")}.`,
          );
      const n = t.desktop.areas.length;
      return [t, n ? `${n} areas on a desktop, ${t.phone.areas.length} on a phone` : "one page, no menu to open"];
    });

    await step("check", async () => {
      const [findings, audit] = await Promise.all([
        draftDeps.mockupCheck(work),
        draftDeps.audit(dir).then(
          (r) => auditLine(r.out),
          () => "npm audit didn't answer, so holes in its packages weren't looked for.",
        ),
      ]);
      const errors = findings.filter((f) => f.level === "error");
      report.check = {
        errors: errors.length,
        warnings: findings.length - errors.length,
        open: errors.slice(0, 20).map((f) => `${f.rule}: ${f.what}`.slice(0, 240)),
      };
      if (errors.length)
        report.warnings.push(
          `The mockup check has ${errors.length === 1 ? "1 open error" : `${errors.length} open errors`}.`,
        );
      if (audit) report.warnings.push(audit);
      return [null, `${errors.length} errors, ${report.check.warnings} warnings`];
    });

    const parts = new Map<LibraryPart, Buffer>([["preview.html", Buffer.from(html)]]);
    await step("picture", async () => {
      const webp = (png: Buffer) => sharp(png).webp({ quality: 88 });
      parts.set("card.webp", await webp(tried.shots.desktop).resize({ width: 960 }).toBuffer());
      for (const w of ["desktop", "tablet", "phone"] as const)
        parts.set(`${w}.webp`, await webp(tried.shots[w]).toBuffer());
      return [null, "card, desktop, tablet and phone"];
    });

    const prompt = await step("describe", async () => {
      const mark = markFile([...files.keys()].map((p) => ({ path: p })));
      if (!mark) report.warnings.push("No file is named after the mark, so people won't see where to put their own.");
      const texts = [...files].filter(([p]) => isText(p) && p !== "package-lock.json");
      for (const name of settings.privateNames) {
        const re = new RegExp(
          `(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`,
          "iu",
        );
        const where = texts.filter(([, b]) => re.test(b.toString("utf8"))).map(([p]) => p);
        if (where.length)
          report.warnings.push(`"${name}" is on your private list and is in ${where.slice(0, 4).join(", ")}.`);
      }
      const images = [...files.keys()].filter((p) =>
        /\.(png|jpe?g|gif|webp|avif|svg|mp4|webm|mp3|wav|glb|gltf|hdr)$/i.test(p),
      );
      if (images.length)
        report.warnings.push(
          `Make sure these pictures and recordings are yours: ${images.slice(0, 6).join(", ")}${images.length > 6 ? ` and ${images.length - 6} more` : ""}.`,
        );
      const pkg = JSON.parse(files.get("package.json")!.toString("utf8")) as Pkg;
      report.swatches = swatchesOf(d.tokens);
      report.madeWith = madeWithOf(d.files, { ...pkg.devDependencies, ...pkg.dependencies });
      if (row.fields.kind === "Component")
        parts.set("code.txt", Buffer.from(allFiles(designSource({ id: row.designId, title }, d))));
      if (own) return [last.prompt, "your prompt kept"];
      if (last?.promptEdited)
        report.warnings.push(
          "The design changed since the prompt you corrected, so this prompt is a new one. Read it again.",
        );
      return [libraryPrompt(row.fields, d), "fields proposed, prompt drafted"];
    });

    await step("licences", async () => {
      const texts = [...files].filter(([p]) => isText(p)).map(([p, b]) => ({ path: p, text: b.toString("utf8") }));
      const fonts: (FontLicence & { path: string })[] = [];
      const bad: string[] = [];
      for (const f of [
        ...[...files].filter(([p]) => FONT_FILE.test(p)).map(([p, data]) => ({ path: p, data })),
        ...inlineFonts(texts),
      ]) {
        const l = fontLicence(f.data);
        if (l?.ofl && l.copyright) fonts.push({ ...l, path: f.path });
        else
          bad.push(
            `${f.path}: the font${l?.family ? ` "${l.family}"` : ""} doesn't say it may be passed on${l?.licence ? ` (it says: ${l.licence.slice(0, 120)})` : ""}.`,
          );
      }
      const packages = await packageLicences(dir, lock);
      for (const p of packages)
        if (!p.allowed)
          bad.push(`${p.name} ${p.version} has the licence "${p.licence}", which isn't on the allowed list.`);
      if (bad.length) throw new Refused(bad);
      files.set("THIRD_PARTY.md", Buffer.from(thirdPartyNotice(title, packages, fonts)));
      if (settings.licence.trim()) files.set("LICENSE.md", Buffer.from(`${settings.licence.trim()}\n`));
      else report.waiting.push("The library's licence isn't written yet, so LICENSE.md isn't inside.");
      return [null, `${packages.length} packages and ${fonts.length} font files, all may be passed on`];
    });

    at = "seal";
    await save();
    const from = Date.now();
    // the same files always give the same zip
    const date = new Date(2000, 0, 1);
    const sorted = [...files].sort(([a], [b]) => (a < b ? -1 : 1));
    parts.set("files.zip", zipFiles(sorted.map(([p, data]) => ({ path: p, data, date }))));
    const store = storeFor(row.storage as StorageKind);
    for (const [name, data] of parts) await store.put(key(row.id, name), data, LIBRARY_PARTS[name]);
    const manifest = sealed(
      {
        files: sorted.map(([p, data]) => ({ path: p, sha256: sha(data), bytes: data.byteLength })),
        parts: [...parts].map(([name, data]) => ({
          name,
          type: LIBRARY_PARTS[name],
          sha256: sha(data),
          bytes: data.byteLength,
        })),
      },
      row.fields,
      prompt,
    );
    report.steps.push({
      step: "seal",
      note: `${files.size} files, ${manifest.seal.slice(0, 12)}`,
      ms: Date.now() - from,
    });
    await save({ status: "ready", prompt, promptEdited: own, manifest });
  } catch (err) {
    if (!(err instanceof Refused)) console.error("[pivot] preparing a library draft failed:", err);
    report.refused = err instanceof Refused ? err.reasons : [err instanceof Error ? err.message : String(err)];
    // this computer's folders have no place in a report either
    report.refused = report.refused.map((r) => r.split(work).join("").slice(0, 1200));
    await save({ status: "refused" }).catch((e) => console.error("[pivot] saving a library draft failed:", e));
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => {});
  }
}

function auditLine(out: string): string | null {
  const start = out.indexOf("{");
  let counts: Record<string, number> | undefined;
  try {
    counts = JSON.parse(out.slice(start)).metadata?.vulnerabilities;
  } catch {
    /* said below */
  }
  if (!counts) return "npm audit didn't answer, so holes in its packages weren't looked for.";
  const found = ["critical", "high", "moderate", "low"].filter((k) => counts[k]).map((k) => `${counts[k]} ${k}`);
  return found.length ? `Known holes in its packages: ${found.join(", ")} (npm audit).` : null;
}

function sealed(m: Omit<LibraryManifest, "seal">, fields: LibraryFields, prompt: string): LibraryManifest {
  return { files: m.files, parts: m.parts, seal: sha(sealText(m, fields, prompt)) };
}

// ---- reading and correcting ----------------------------------------------------------------------------------------------------------

function toDTO(r: Row): LibraryDraftDTO {
  // PIVOT was stopped while it prepared this one
  const lost = r.status === "preparing" && !running.has(r.id);
  return {
    id: r.id,
    designId: r.designId,
    name: r.name,
    status: lost ? "refused" : (r.status as LibraryDraftDTO["status"]),
    step: r.step as LibraryStep,
    fields: r.fields,
    gaps: r.status === "ready" ? fieldGaps(r.fields, r.prompt, r.usage) : [],
    prompt: r.prompt,
    promptEdited: r.promptEdited,
    report: lost ? { ...r.report, refused: ["PIVOT stopped while it was preparing. Prepare it again."] } : r.report,
    manifest: r.manifest,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export async function listDrafts(): Promise<LibraryDraftDTO[]> {
  const db = await getDb();
  return (await db.select().from(libraryDrafts).orderBy(desc(libraryDrafts.createdAt))).map(toDTO);
}

async function draftRow(id: string): Promise<Row | null> {
  const db = await getDb();
  const [row] = await db.select().from(libraryDrafts).where(eq(libraryDrafts.id, id)).limit(1);
  return row ?? null;
}

export async function getDraft(id: string): Promise<LibraryDraftDTO | null> {
  const row = await draftRow(id);
  return row && toDTO(row);
}

const draftEdit = z
  .object({
    name: z.string().trim().min(1).max(100),
    description: z.string().trim().max(DESCRIPTION_MAX),
    kind: z.enum(LIBRARY_KINDS),
    type: z.enum(LIBRARY_TYPES).nullable(),
    colour: z.enum(LIBRARY_COLOURS).nullable(),
    styles: z.array(z.enum(LIBRARY_STYLES)).max(2),
    prompt: z.string().trim().max(20_000),
  })
  .partial()
  .strict();

/** The owner's corrections to the card and the prompt. The files stay as they were tried; the seal covers both. */
export async function updateDraft(id: string, raw: unknown): Promise<LibraryDraftDTO | null> {
  const { prompt, ...card } = draftEdit.parse(raw);
  const row = await draftRow(id);
  if (!row) return null;
  if (row.status !== "ready" || !row.manifest) throw new LibraryError("Only a finished draft can be corrected.");
  const fields = { ...row.fields, ...card };
  const bad = privateThings(
    [
      { path: "The card", text: `${fields.name}\n${fields.description}` },
      { path: "The prompt", text: prompt ?? "" },
    ],
    {},
  );
  if (bad.length) throw new LibraryError(bad.join(" "));
  let text = prompt ?? row.prompt;
  // PIVOT's own draft names the item; the owner's words are never rewritten
  if (prompt === undefined && !row.promptEdited)
    text = text
      .replaceAll(`"${row.fields.name}"`, () => `"${fields.name}"`)
      .replace(row.fields.description, () => fields.description);
  const db = await getDb();
  const [next] = await db
    .update(libraryDrafts)
    .set({
      fields,
      prompt: text,
      promptEdited: row.promptEdited || (prompt !== undefined && prompt !== row.prompt),
      manifest: sealed(row.manifest, fields, text),
      updatedAt: new Date(),
    })
    .where(eq(libraryDrafts.id, id))
    .returning();
  return toDTO(next);
}

/** One of the draft's own files, checked against its sha256. */
export async function draftPart(
  id: string,
  name: string,
): Promise<{ data: Buffer; type: string; file: string } | null> {
  const row = await draftRow(id);
  const part = row?.manifest?.parts.find((p) => p.name === name);
  if (!row || !part) return null;
  const data = await storeFor(row.storage as StorageKind).get(key(id, part.name));
  if (!data) return null;
  if (sha(data) !== part.sha256) throw new LibraryError(`${name} isn't the file that was sealed.`);
  return { data, type: part.type, file: part.name === "files.zip" ? `${row.name}.zip` : `${row.name}-${part.name}` };
}

async function removeRow(row: Row) {
  const store = storeFor(row.storage as StorageKind);
  for (const name of Object.keys(LIBRARY_PARTS)) await store.delete(key(row.id, name));
  const db = await getDb();
  await db.delete(libraryDrafts).where(eq(libraryDrafts.id, row.id));
}

export async function deleteDraft(id: string): Promise<boolean> {
  if (running.has(id)) throw new LibraryError("It is still being prepared.");
  const row = await draftRow(id);
  if (row) await removeRow(row);
  return !!row;
}

/** Drafts nobody published in 30 days go, with their files (G5). Runs before a new one is prepared. */
export async function sweepDrafts(now = new Date()): Promise<number> {
  const db = await getDb();
  const old = await db
    .select()
    .from(libraryDrafts)
    .where(lt(libraryDrafts.updatedAt, new Date(now.getTime() - DAYS_KEPT * 24 * 60 * MINUTE)));
  for (const row of old) if (!running.has(row.id)) await removeRow(row);
  return old.length;
}
