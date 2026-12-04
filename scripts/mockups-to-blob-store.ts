// Moves design mockups saved before 2026-12-03 out of the database and into the blob store, one step at a time
// (docs/mockup-storage-plan.md, packages/core/src/mockup-move.ts). Each step can run again; none deletes a file.
//
//   npx tsx scripts/mockups-to-blob-store.ts [--step dry-run|copy|verify|clear|inline] [--real] [--no-vacuum]
//
// Without --real it works on a scratch PIVOT only: PIVOT_DATA_DIR must be a folder made by
// `node scripts/start.mjs --scratch <dir>` (stop that server first: its local database opens in one process at a
// time), .env is never read, and DATABASE_URL or R2 keys in the environment make it refuse.
// With --real it reads the repo's .env and works on the real database and bucket. It never applies a migration
// there: start PIVOT on this code first (that applies 0014), and run each writing step only with the owner's go-ahead.
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "../apps/cli/lib/paths.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const stepAt = args.indexOf("--step");
const step = stepAt >= 0 ? args[stepAt + 1] : "dry-run";
const real = flag("--real");

const fail = (why: string): never => {
  console.error(`› Nothing was done: ${why}`);
  process.exit(1);
};

const STEPS = ["dry-run", "copy", "verify", "clear", "inline"];
if (!STEPS.includes(step)) fail(`--step must be one of ${STEPS.join(", ")}`);
const R2_KEYS = ["R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "R2_ENDPOINT", "R2_ACCOUNT_ID"];

if (real) {
  loadEnvFile(path.join(root, ".env"));
  if (!process.env.DATABASE_URL) fail("--real needs DATABASE_URL in .env");
  if (!process.env.R2_ACCESS_KEY_ID || !process.env.R2_BUCKET) fail("--real needs the R2 keys in .env");
  // never let this script migrate the real database: 0014 must already be there
  // postgres is a dependency of packages/core, not of the repo root
  const postgres = createRequire(path.join(root, "packages/core/package.json"))(
    "postgres",
  ) as typeof import("postgres");
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.delete("channel_binding");
  const sql = postgres(url.toString(), { max: 1, onnotice: () => {} });
  const cols = await sql`select column_name from information_schema.columns
    where table_name = 'design_mockups' and column_name = 'html_key'`;
  await sql.end();
  if (cols.length === 0) fail("the database doesn't have migration 0014 yet; start PIVOT on this code first");
} else {
  const dir = process.env.PIVOT_DATA_DIR;
  if (!dir) fail("set PIVOT_DATA_DIR to a scratch PIVOT's folder, or pass --real");
  const resolved = path.resolve(dir!.replace(/^~(?=$|\/)/, os.homedir()));
  for (const realDir of [path.join(os.homedir(), ".pivot"), path.join(os.homedir(), ".stan-bag")])
    if (resolved === realDir || resolved.startsWith(realDir + path.sep)) fail(`${resolved} is your real data folder`);
  let marker: { scratch?: boolean } | null = null;
  try {
    marker = JSON.parse(fs.readFileSync(path.join(resolved, "pivot-scratch.json"), "utf8"));
  } catch {}
  if (marker?.scratch !== true) fail(`${resolved} has no pivot-scratch.json: it isn't a scratch PIVOT`);
  if (process.env.DATABASE_URL) fail("DATABASE_URL is set; a scratch run uses the folder's own database");
  if (R2_KEYS.some((k) => process.env[k])) fail("R2 keys are set; a scratch run uses the folder's own storage");
  process.env.PIVOT_DATA_DIR = resolved;
}
process.env.PIVOT_MIGRATIONS_DIR ??= path.join(root, "packages/core/src/db/migrations");

const { moveMockups } = await import("../packages/core/src/mockup-move");
const { closeDb } = await import("../packages/core/src/db/client");
const { storageMode } = await import("../packages/core/src/storage");

console.log(
  `› ${step} on the ${real ? "real" : "scratch"} PIVOT (database: ${process.env.DATABASE_URL ? "Neon" : "local"}, ` +
    `files: ${storageMode()})`,
);
try {
  const report = await moveMockups(step as Parameters<typeof moveMockups>[0], { vacuum: !flag("--no-vacuum") });
  console.log(JSON.stringify(report, null, 2));
  if (report.failed.length) process.exitCode = 2;
} finally {
  await closeDb();
}
