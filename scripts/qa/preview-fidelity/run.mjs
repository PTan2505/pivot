#!/usr/bin/env node
// The preview fidelity regression set (docs/preview-fidelity-plan.md, Phase 3). Builds a fixed set of components on a
// scratch PIVOT and checks each build's fidelity verdict, signals and score against what is expected:
//
// - fixtures.mjs: PIVOT's own component, which must stay `clean`, and mutated copies that must come out `check` with
//   exactly their one signal. They need no 21st image and spend no 21st retrieval.
// - library.json: components saved from 21st.dev, read from the scratch PIVOT (their code isn't in this repo: its
//   licence is unknown). Verdict and signals must match; the score may move by SCORE_TOLERANCE.
//
//   PIVOT_E2E_SCRATCH=1 PIVOT_DATA_DIR=<scratch folder> node scripts/qa/preview-fidelity/run.mjs <scratch url>
//       [--only fixtures|library]   run one half
//       [--update]                  rewrite library.json from this run (only after looking at why a value moved)
//   PIVOT_E2E_SCRATCH=1 PIVOT_DATA_DIR=<scratch folder> node scripts/qa/preview-fidelity/run.mjs seed <from url> <scratch url>
//       copies library.json's components from another PIVOT on this machine into the scratch one. It only reads
//       (GET) the PIVOT it copies from.
//
// It writes to the scratch PIVOT only (scratch-guard.mjs), and builds there on this machine (npm installs from
// registry.npmjs.org). Run it before each release. Prints one line per check and exits 1 if any fails.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertScratch } from "../scratch-guard.mjs";
import { CASES, caseInput } from "./fixtures.mjs";
import { SCORE_TOLERANCE, compareReport, libraryEntry } from "./compare.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const LIBRARY = path.join(here, "library.json");
const BUILD_TIMEOUT_MS = 25 * 60_000;
const POLL_MS = 2_000;

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const update = args.includes("--update");
if (update) args.splice(args.indexOf("--update"), 1);
const only = flag("--only");
if (only && !["fixtures", "library"].includes(only)) fail("--only takes fixtures or library");

function fail(msg) {
  console.error(msg);
  process.exit(2);
}

const trimBase = (u) => u.replace(/\/+$/, "");
const READ = { "sec-fetch-site": "same-origin" };

async function getJson(base, p) {
  const res = await fetch(`${base}${p}`, { headers: READ });
  if (!res.ok) throw new Error(`GET ${p} answered ${res.status}`);
  return res.json();
}

/** The scratch PIVOT, checked before anything is written, and how to write to it (its own API token). */
async function scratch(url) {
  const base = trimBase(url);
  const { dir } = await assertScratch({ base, dataDir: process.env.PIVOT_DATA_DIR });
  const token = fs.readFileSync(path.join(dir, "api-token"), "utf8").trim();
  const post = async (p, body) => {
    const res = await fetch(`${base}${p}`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`POST ${p} answered ${res.status}: ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : {};
  };
  return { base, post };
}

const listComponents = async (base) => {
  const d = await getJson(base, "/api/resources?type=component");
  return Array.isArray(d) ? d : (d.items ?? []);
};

const readLibrary = () => JSON.parse(fs.readFileSync(LIBRARY, "utf8"));

// ---- seed ------------------------------------------------------------------------------------------------------------

/** What save_component takes, from a component as a PIVOT stores it. */
function inputOf(r) {
  const c = r.meta.component;
  const keep = (k) => (c[k] !== undefined && c[k] !== null ? { [k]: c[k] } : {});
  return {
    provider: c.provider,
    providerId: c.providerId,
    name: r.title,
    pageUrl: c.pageUrl,
    author: c.author,
    licence: c.licence,
    files: c.files.map(({ path: p, role, language, code }) => ({ path: p, role, language, code })),
    ...keep("npmDependencies"),
    ...keep("registryDependencies"),
    ...keep("cssVars"),
    ...keep("installCommand"),
    ...keep("previewImageUrl"),
    ...keep("videoUrl"),
    ...(r.description ? { description: r.description.slice(0, 2000) } : {}),
    status: c.status,
    replaceCode: true,
  };
}

async function seed(fromUrl, toUrl) {
  const from = trimBase(fromUrl);
  const u = new URL(from);
  if (!["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)) fail(`${from} isn't on this machine`);
  const to = await scratch(toUrl);
  if (from === to.base) fail("copying a PIVOT into itself");
  const wanted = readLibrary();
  const found = new Map((await listComponents(from)).map((r) => [r.meta?.component?.providerId, r]));
  let missing = 0;
  for (const w of wanted) {
    const r = found.get(w.providerId);
    if (!r) {
      missing++;
      console.log(`MISSING ${w.name} (${w.providerId}) isn't on ${from}`);
      continue;
    }
    const full = await getJson(from, `/api/resources/${r.id}`);
    const saved = await to.post("/api/components", inputOf(full.resource ?? full));
    console.log(`COPIED ${w.name}: ${saved.outcome}${saved.build === "started" ? ", building" : ""}`);
  }
  process.exit(missing ? 1 : 0);
}

// ---- run -------------------------------------------------------------------------------------------------------------

/** Waits until every resource's build started at or after `since` has finished; returns each resource as it ended. */
async function waitForBuilds(base, ids, since) {
  const deadline = Date.now() + BUILD_TIMEOUT_MS;
  const done = new Map();
  while (done.size < ids.length) {
    if (Date.now() > deadline) break;
    for (const id of ids) {
      if (done.has(id)) continue;
      const got = await getJson(base, `/api/resources/${id}`);
      const r = got.resource ?? got;
      const p = r.meta?.component?.preview;
      if (p && p.status !== "building" && p.builtAt && p.builtAt >= since) done.set(id, r);
    }
    if (done.size < ids.length) await new Promise((ok) => setTimeout(ok, POLL_MS));
  }
  return done;
}

async function run(url) {
  const s = await scratch(url);
  const since = new Date(Date.now() - 1000).toISOString();
  /** { label, id, expect, library? } */
  const runs = [];

  if (only !== "library") {
    for (const [i, c] of CASES.entries()) {
      const saved = await s.post("/api/components", caseInput(c, i));
      const id = saved.resource.id;
      if (saved.build !== "started") await s.post(`/api/components/${id}/preview`);
      runs.push({ label: `fixture ${c.slug}`, id, expect: c.expect });
    }
  }
  let missing = [];
  if (only !== "fixtures") {
    const byProvider = new Map((await listComponents(s.base)).map((r) => [r.meta?.component?.providerId, r]));
    for (const w of readLibrary()) {
      const r = byProvider.get(w.providerId);
      if (!r) {
        missing.push(w);
        continue;
      }
      await s.post(`/api/components/${r.id}/preview`);
      runs.push({ label: `library ${w.name}`, id: r.id, expect: w, library: true });
    }
  }

  console.log(`Building ${runs.length} components on ${s.base}, one at a time…`);
  const ended = await waitForBuilds(
    s.base,
    runs.map((r) => r.id),
    since,
  );

  let failed = 0;
  const measured = [];
  for (const r of runs) {
    const res = ended.get(r.id);
    const problems = res
      ? compareReport(r.expect, res.meta.component.preview, { since, library: !!r.library })
      : [`no finished build within ${BUILD_TIMEOUT_MS / 60_000} minutes`];
    if (problems.length) failed++;
    const p = res?.meta.component.preview;
    // a failed build keeps the report of the build before it: show the status instead
    const f = p?.status === "ready" ? p.fidelity : undefined;
    const score = f?.score !== undefined ? `, score ${f.score}` : "";
    console.log(
      `${problems.length ? "FAIL" : "PASS"} ${r.label}: ${f?.verdict ?? p?.status ?? "no build"}${score}${problems.length ? ` (${problems.join("; ")})` : ""}`,
    );
    if (r.library && f) measured.push(libraryEntry(r.expect, f));
  }
  for (const w of missing) {
    failed++;
    console.log(`FAIL library ${w.name}: not on this PIVOT (copy it with: run.mjs seed <from url> ${s.base})`);
  }

  if (update) {
    if (missing.length || measured.length !== runs.filter((r) => r.library).length)
      fail("Not updating library.json: some library components didn't build or aren't here.");
    fs.writeFileSync(LIBRARY, JSON.stringify(measured, null, 2) + "\n");
    console.log(`Updated ${path.relative(process.cwd(), LIBRARY)} from this run.`);
  }
  console.log(
    `${runs.length + missing.length - failed} passed, ${failed} failed (score tolerance ±${SCORE_TOLERANCE}).`,
  );
  process.exit(failed && !update ? 1 : 0);
}

// a refusal (scratch-guard.mjs) or a failed request ends the run with its message, not a stack
try {
  if (args[0] === "seed") {
    if (args.length !== 3) fail("usage: run.mjs seed <from url> <scratch url>");
    await seed(args[1], args[2]);
  } else {
    if (args.length !== 1) fail("usage: run.mjs <scratch url> [--only fixtures|library] [--update]");
    await run(args[0]);
  }
} catch (err) {
  fail(err instanceof Error ? err.message : String(err));
}
