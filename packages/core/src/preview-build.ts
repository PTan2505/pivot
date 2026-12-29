// Builds a component's or a saved design's preview (docs/component-store-plan.md, Phase 5; docs/my-designs-plan.md,
// Phase 3): the saved files bundled with esbuild and styled with Tailwind v4 into one self-contained HTML file
// (build-page.ts), stored as its `component-preview` and served only by the preview origin (preview-server.ts).
//
// Where it runs (SPEC §21, updated 2026-11-28): on GitHub Actions in the owner's private builder repo when cloud builds
// are set up (cloud-build.ts), else on this machine, one build at a time, in <data folder>/component-builds/<hash>/,
// removed afterwards. Either way the npm packages come from registry.npmjs.org only, with install scripts off.
//
// When it runs: a component builds by itself each time a save brings new code (autoBuildComponent, called by the save
// route), and again when the owner presses Build preview; a saved design builds when the owner asks, because its files
// are uploaded after it is saved. A rejected component never builds. A build PIVOT was waiting for when it stopped is
// picked up again when it starts (resumePreviewBuilds).
import fs from "node:fs/promises";
import path from "node:path";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getAsset, readAssetBytes } from "./assets";
import { buildKey, PAGE_TOO_BIG, runBuildJob, runNpmInstall, type BuildJob } from "./build-page";
import { withCssVars } from "./css-vars";
import {
  awaitCloudBuild,
  cloudBuildConfig,
  startCloudBuild,
  type CloudBuildOutput,
  type CloudConfig,
} from "./cloud-build";
import { MAX_PREVIEW_BYTES, PreviewError, previewHolder, setComponentPreview } from "./component-preview";
import { componentOf } from "./components";
import { missingFilesLine, missingLocalFiles } from "./imports";
import { joinKit } from "./my-designs";
import { dataDir } from "./config";
import { checkPage, fidelityOf, isReferenceUrl, MAX_REFERENCE_BYTES } from "./fidelity";
import { safeFetch } from "./net-guard";
import { getDb } from "./db/client";
import { resources } from "./db/schema";
import { myDesignPreviewPlan } from "./preview-plan";
import type { ComponentMeta, MyDesignMeta, PreviewState } from "./types";

export { myDesignPreviewPlan };
export { bundleHtmlPage, bundlePage, candidatesOf, runNpmInstall, tailwindCss, twAnimateFile } from "./build-page";

const ERROR_CHARS = 1200;

/** 21st's preview image for the check (fidelity.ts), fetched through the network guard, or why there is none. */
async function fetchReference(url: string | undefined): Promise<{ reference?: Buffer; note?: string }> {
  if (!url) return { note: "There is no 21st preview image to compare with." };
  if (!isReferenceUrl(url)) return { note: "The 21st preview image's link isn't on cdn.21st.dev." };
  try {
    const { response, body } = await safeFetch(url, {
      accept: "image/*",
      maxBytes: MAX_REFERENCE_BYTES + 1,
      timeoutMs: 15_000,
    });
    if (!response.ok) return { note: `21st's preview image didn't load (HTTP ${response.status}).` };
    if (body.byteLength > MAX_REFERENCE_BYTES) return { note: "21st's preview image is over 6 MB." };
    return { reference: body };
  } catch {
    return { note: "21st's preview image didn't load." };
  }
}

/**
 * Testing seams: the npm install, where a build folder goes, the cloud builder's settings, and (added 2026-12-09) the
 * fidelity check's browser step and its fetch of 21st's image.
 */
export const buildDeps = {
  npmInstall: (dir: string) => runNpmInstall(dir),
  buildsDir: () => path.join(dataDir(), "component-builds"),
  cloud: (): CloudConfig | null => cloudBuildConfig(),
  checkPage: (htmlFile: string, opts: { reference?: Buffer } = {}) => checkPage(htmlFile, opts),
  referenceImage: (url: string | undefined) => fetchReference(url),
};

async function setPreviewState(resourceId: string, preview: PreviewState) {
  const db = await getDb();
  const [row] = await db.select().from(resources).where(eq(resources.id, resourceId)).limit(1);
  const holder = row && previewHolder(row);
  if (!row || !holder) return;
  const c = holder.value;
  // keep the last good preview showing while a new one builds or fails
  const keep =
    c.preview?.status === "ready" || c.preview?.sha256
      ? {
          assetId: c.preview.assetId,
          sha256: c.preview.sha256,
          // the check belongs to the page that keeps showing
          ...(c.preview.fidelity ? { fidelity: c.preview.fidelity } : {}),
        }
      : {};
  await db
    .update(resources)
    .set({ meta: { ...(row.meta ?? {}), [holder.key]: { ...c, preview: { ...keep, ...preview } } } })
    .where(eq(resources.id, resourceId));
}

// ---- running builds -------------------------------------------------------------------------------------------------

/** The latest build asked for, by resource. A newer one replaces an older one: the older one's page is dropped. */
const latest = new Map<string, number>();
let tickets = 0;
/** Builds on this machine run one after another. */
let localQueue: Promise<unknown> = Promise.resolve();

/** A build is waiting or running in this process: for this resource, or for any. */
export function isBuilding(resourceId?: string) {
  return resourceId ? latest.has(resourceId) : latest.size > 0;
}

class Superseded extends Error {}

/**
 * Runs `job` on this machine once the builds before it are done. With `check` (a component), the built page is then
 * checked against 21st's preview (fidelity.ts); a check that fails leaves the build as it is.
 */
function buildHere(job: BuildJob, current: () => boolean, check?: { reference?: string }): Promise<CloudBuildOutput> {
  const run = localQueue.then(async () => {
    if (!current()) throw new Superseded();
    const dir = path.join(buildDeps.buildsDir(), buildKey(job.files, [...job.deps, { name: job.kind }]));
    try {
      const html = await runBuildJob(dir, job, (d) => buildDeps.npmInstall(d));
      if (!check || job.kind !== "component") return { html };
      try {
        const file = path.join(dir, "__pivot_check.html");
        await fs.writeFile(file, html);
        const ref = await buildDeps.referenceImage(check.reference);
        const { report, shot } = await fidelityOf(job.files, html, file, {
          reference: ref.reference,
          referenceNote: ref.note,
          page: (f, o) => buildDeps.checkPage(f, o),
        });
        return { html, fidelity: report, checkShots: { pivot: shot, reference: ref.reference } };
      } catch (err) {
        console.error("[pivot] the fidelity check failed:", err instanceof Error ? err.message : err);
        return { html };
      }
    } finally {
      await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  });
  localQueue = run.catch(() => {});
  return run;
}

/** Waits for `work` and stores its page, or its error, unless a newer build of the resource replaced this one. */
async function finish(
  resourceId: string,
  from: {
    codeSha256: string;
    inputs?: string;
    startedAt: string;
    runner: "local" | "cloud";
    job?: string;
    /** 21st's preview image, which PIVOT keeps with a cloud build's check (the builder doesn't send it back). */
    reference?: string;
  },
  work: () => Promise<CloudBuildOutput>,
  current: () => boolean,
) {
  try {
    const { html, recording, recordError, fidelity, checkShots } = await work();
    if (!current()) return;
    let shots = checkShots;
    if (fidelity && !shots?.reference && from.reference) {
      const ref = await buildDeps.referenceImage(from.reference).catch(() => ({ reference: undefined }));
      if (ref.reference) shots = { ...shots, reference: ref.reference };
    }
    if (Buffer.byteLength(html) > MAX_PREVIEW_BYTES) throw new PreviewError(PAGE_TOO_BIG);
    await setComponentPreview(resourceId, html, {
      builtFrom: from.codeSha256,
      inputs: from.inputs,
      runner: from.runner,
      recording,
      recordError,
      fidelity,
      checkShots: fidelity ? shots : undefined,
    });
  } catch (err) {
    if (!current() || err instanceof Superseded) return;
    const msg = err instanceof Error ? err.message : String(err);
    await setPreviewState(resourceId, {
      status: "failed",
      builtFrom: from.codeSha256,
      inputs: from.inputs,
      builtAt: from.startedAt,
      runner: from.runner,
      error: msg.slice(0, ERROR_CHARS),
    }).catch((e) => console.error("[pivot] couldn't record a failed build:", e instanceof Error ? e.message : e));
  } finally {
    if (current()) latest.delete(resourceId);
  }
}

/** What a build reads (every file, support files too, and the dependencies), so a save that changes it builds again. */
const inputsOf = (job: Pick<BuildJob, "files" | "deps">) => buildKey(job.files, job.deps);

function track(resourceId: string) {
  const mine = ++tickets;
  latest.set(resourceId, mine);
  return () => latest.get(resourceId) === mine;
}

/**
 * Starts one build and returns at once; the page follows `preview.status` (building → ready or failed, with the
 * error). In the cloud when it is set up, else on this machine after the builds before it. A cloud build that can't
 * start (no token, no R2, GitHub refused) is recorded as failed, with the reason.
 */
async function runBuild(resourceId: string, codeSha256: string, job: BuildJob, check?: { reference?: string }) {
  const current = track(resourceId);
  const startedAt = new Date().toISOString();
  const inputs = inputsOf(job);
  let cloud: CloudConfig | null = null;
  let jobId: string | undefined;
  try {
    cloud = buildDeps.cloud();
    // a component's cloud build also takes PIVOT's screenshots and video of it; a saved design has the owner's own
    if (cloud) jobId = await startCloudBuild(job, cloud, { record: job.kind === "component", check });
  } catch (err) {
    // only the cloud's settings or start can fail here
    const done = finish(
      resourceId,
      { codeSha256, inputs, startedAt, runner: "cloud" },
      () => Promise.reject(err),
      current,
    );
    await done;
    return { status: "failed" as const, done };
  }
  const runner = cloud ? ("cloud" as const) : ("local" as const);
  await setPreviewState(resourceId, {
    status: "building",
    builtFrom: codeSha256,
    inputs,
    builtAt: startedAt,
    runner,
    ...(jobId ? { job: jobId } : {}),
  });
  const work = cloud ? () => awaitCloudBuild(jobId!, cloud, new Date(startedAt)) : () => buildHere(job, current, check);
  const done = finish(
    resourceId,
    { codeSha256, inputs, startedAt, runner, job: jobId, reference: check?.reference },
    work,
    current,
  );
  return { status: "building" as const, done };
}

// ---- components -----------------------------------------------------------------------------------------------------

const rejectedNow = (c: ComponentMeta) => c.review?.verdict === "rejected" && c.review.codeSha256 === c.codeSha256;

async function loadComponent(resourceId: string) {
  const db = await getDb();
  const [row] = await db.select().from(resources).where(eq(resources.id, resourceId)).limit(1);
  const c = row && !row.deletedAt ? componentOf(row as { meta: Record<string, unknown> }) : null;
  if (!row || row.type !== "component" || !c) throw new PreviewError("No such component.");
  return c;
}

/**
 * Starts building a component's preview (Build preview on its page) and returns at once; the page follows
 * `meta.component.preview.status`. A rejected component is never built. (added 2026-11-30) A component whose code
 * imports project files that aren't saved fails at once with their names, without spending a build.
 */
/** What a component's build reads: its files, led by its CSS variables when it has some (`css-vars.ts`), and its dependencies. */
const componentJob = (c: ComponentMeta): BuildJob => ({
  kind: "component",
  files: withCssVars(c.files, c.cssVars, c.globalCss),
  deps: c.npmDependencies,
});

export async function startComponentPreviewBuild(resourceId: string) {
  const c = await loadComponent(resourceId);
  if (rejectedNow(c)) throw new PreviewError("This component was rejected in its review; PIVOT doesn't build it.");
  const job = componentJob(c);
  const missing = missingLocalFiles(c.files);
  if (missing.length) {
    track(resourceId); // replaces a build still running, whose page would be older than this save
    latest.delete(resourceId);
    await setPreviewState(resourceId, {
      status: "failed",
      builtFrom: c.codeSha256,
      inputs: inputsOf(job),
      builtAt: new Date().toISOString(),
      error: `${missingFilesLine(missing)} ${missing.length === 1 ? "Save it as a support file at that path" : "Save them as support files at those paths"} with save_component; the preview builds once ${missing.length === 1 ? "it is" : "they are"} in.`,
    });
    return { status: "failed" as const, done: Promise.resolve() };
  }
  // (added 2026-12-09) a component's build is checked against 21st's preview image (fidelity.ts)
  return runBuild(resourceId, c.codeSha256, job, { reference: c.previewImageUrl });
}

/**
 * Builds a component's preview after a save, when the save changed what the build reads (SPEC §1 #38, updated
 * 2026-11-30): its code, its support files or its dependencies. Not when that already has a build (ready, building or
 * failed: Rebuild preview tries again), and never for a rejected component.
 */
export async function autoBuildComponent(resourceId: string): Promise<"started" | "skipped"> {
  const c = await loadComponent(resourceId);
  if (rejectedNow(c)) return "skipped";
  const p = c.preview;
  if (p && p.status !== "none") {
    const same = p.inputs
      ? p.inputs === inputsOf(componentJob(c))
      : // a build from before inputs were kept: only a good one counts, a failed one may have lacked a support file
        p.builtFrom === c.codeSha256 && p.status !== "failed";
    if (same) return "skipped";
  }
  const r = await startComponentPreviewBuild(resourceId);
  return r.status === "failed" ? "skipped" : "started";
}

// ---- saved designs --------------------------------------------------------------------------------------------------

/**
 * Starts building a saved design's preview and returns at once; the page follows `meta.myDesign.preview.status`. An
 * HTML demo installs npm packages only when the design lists some (exact versions); a React design always does.
 */
export async function startMyDesignPreviewBuild(resourceId: string) {
  const db = await getDb();
  const [row] = await db.select().from(resources).where(eq(resources.id, resourceId)).limit(1);
  const stored =
    row && !row.deletedAt && row.type === "my_design" ? (row.meta?.myDesign as MyDesignMeta | undefined) : null;
  if (!row || !stored) throw new PreviewError("No such design.");
  const d = await joinKit(stored);
  const plan = myDesignPreviewPlan(d);
  if (plan.kind === "none") throw new PreviewError(plan.reason);
  const binary: { path: string; data: Buffer }[] = [];
  for (const a of d.assets) {
    const asset = await getAsset(a.assetId);
    const data = asset && (await readAssetBytes(asset));
    if (data) binary.push({ path: a.path, data });
  }
  return runBuild(resourceId, d.codeSha256, {
    kind: plan.kind,
    files: d.files,
    deps: d.dependencies,
    binary,
    ...(plan.kind === "html" ? { html: plan.file } : {}),
  });
}

// ---- after a restart ------------------------------------------------------------------------------------------------

/**
 * Picks up the builds that were running when PIVOT stopped: a cloud build is waited for again (its job is still in R2
 * and on GitHub); a build on this machine starts again. Run once, at startup.
 */
export async function resumePreviewBuilds() {
  const db = await getDb();
  const rows = await db
    .select()
    .from(resources)
    .where(and(inArray(resources.type, ["component", "my_design"]), isNull(resources.deletedAt)));
  for (const row of rows) {
    const holder = previewHolder(row);
    const p = holder?.value.preview;
    if (!holder || p?.status !== "building" || isBuilding(row.id)) continue;
    const codeSha256 = p.builtFrom ?? holder.value.codeSha256;
    const startedAt = p.builtAt ?? new Date().toISOString();
    try {
      const cloud = p.runner === "cloud" && p.job ? buildDeps.cloud() : null;
      if (cloud && p.job) {
        const job = p.job;
        void finish(
          row.id,
          {
            codeSha256,
            inputs: p.inputs,
            startedAt,
            runner: "cloud",
            job,
            reference: row.type === "component" ? (holder.value as ComponentMeta).previewImageUrl : undefined,
          },
          () => awaitCloudBuild(job, cloud, new Date(startedAt)),
          track(row.id),
        );
      } else if (row.type === "component") await startComponentPreviewBuild(row.id);
      else await startMyDesignPreviewBuild(row.id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await setPreviewState(row.id, {
        status: "failed",
        builtFrom: codeSha256,
        builtAt: startedAt,
        runner: p.runner,
        error: `PIVOT stopped while this was building, and couldn't start it again: ${msg}`.slice(0, ERROR_CHARS),
      });
    }
  }
}
