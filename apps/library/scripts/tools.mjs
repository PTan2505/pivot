// What starting the library here and putting it online have in common.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** For everything that needs no Cloudflare account: a token in the environment isn't passed on. */
export const env = { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1", WRANGLER_HIDE_BANNER: "true" };
delete env.CLOUDFLARE_API_TOKEN;

export const bin = (name) => path.join(app, "node_modules/.bin", name);
export function run(what, cmd, args) {
  const r = spawnSync(cmd, args, { cwd: app, env, encoding: "utf8" });
  if (r.status === 0) return;
  console.error(`› ${what} failed\n${r.stdout ?? ""}${r.stderr ?? r.error?.message ?? ""}`);
  process.exit(1);
}

/** A checkout from before the library, or a new one, gets its packages, exactly as locked. */
export function installed() {
  if (fs.existsSync(bin("vite")) && fs.existsSync(bin("wrangler"))) return;
  console.log("› Installing the library's packages");
  run("Installing", "pnpm", ["install", "--frozen-lockfile", "--filter", "library..."]);
}

/** The pages, and pivot-take beside them at /take.tgz: "Copy command" fetches it from the site itself. */
export function buildSite() {
  const dist = path.join(app, "dist");
  console.log("› Building the site");
  run("The build", bin("vite"), ["build", "--logLevel", "warn"]);
  run("Packing pivot-take", "npm", ["pack", "./take", "--pack-destination", dist, "--silent"]);
  const tgz = fs.readdirSync(dist).find((f) => /^pivot-take-.*\.tgz$/.test(f));
  fs.renameSync(path.join(dist, tgz), path.join(dist, "take.tgz"));
}
