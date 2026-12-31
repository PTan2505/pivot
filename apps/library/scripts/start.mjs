#!/usr/bin/env node
// `pnpm library:start`: the whole library on this computer, at http://localhost:4600, with its previews on
// http://127.0.0.1:4600. Cloudflare's own runtime runs it, with a database and files kept in one folder here. Nothing is
// sent anywhere, and signing in is a stand-in page where you pick who you are.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const option = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const state = path.resolve(option("state") ?? path.join(os.homedir(), ".pivot-library-local"));
const port = Number(option("port") ?? 4600);
const env = { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1", WRANGLER_HIDE_BANNER: "true" };
delete env.CLOUDFLARE_API_TOKEN; // nothing here speaks to Cloudflare

const run = (what, cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: app, env, encoding: "utf8" });
  if (r.status === 0) return;
  console.error(`› ${what} failed\n${r.stdout ?? ""}${r.stderr ?? r.error?.message ?? ""}`);
  process.exit(1);
};
const bin = (name) => path.join(app, "node_modules/.bin", name);

// a checkout from before the library, or a new one: its packages, exactly as locked
if (!fs.existsSync(bin("vite")) || !fs.existsSync(bin("wrangler"))) {
  console.log("› Installing the library's packages");
  run("Installing", "pnpm", ["install", "--frozen-lockfile", "--filter", "library..."]);
}

fs.mkdirSync(state, { recursive: true, mode: 0o700 });
const keys = path.join(state, "keys.env");
if (!fs.existsSync(keys))
  fs.writeFileSync(
    keys,
    `UPLOAD_KEY=${randomBytes(24).toString("base64url")}\nOWNER_SETUP_CODE=${randomBytes(9).toString("base64url")}\n`,
    { mode: 0o600 },
  );

if (!process.argv.includes("--built")) {
  console.log("› Building the site");
  run("The build", bin("vite"), ["build", "--logLevel", "warn"]);
  run("Packing pivot-take", "npm", ["pack", "./take", "--pack-destination", path.join(app, "dist"), "--silent"]);
  const tgz = fs.readdirSync(path.join(app, "dist")).find((f) => /^pivot-take-.*\.tgz$/.test(f));
  fs.renameSync(path.join(app, "dist", tgz), path.join(app, "dist/take.tgz"));
}
run("Preparing the database", bin("wrangler"), [
  ...["d1", "migrations", "apply", "pivot-library", "--local", "--persist-to", state],
]);

const at = `http://localhost:${port}`;
const vars = {
  SITE_URL: at,
  PREVIEW_URL: `http://127.0.0.1:${port}`,
  TAKE_COMMAND: `npx --yes ${at}/take.tgz`,
};
const server = spawn(
  bin("wrangler"),
  [
    ...["dev", "--local", "--ip", "127.0.0.1", "--port", String(port), "--persist-to", state, "--env-file", keys],
    ...["--log-level", "warn", "--show-interactive-dev-session=false"],
    ...Object.entries(vars).flatMap(([k, v]) => ["--var", `${k}:${v}`]),
  ],
  { cwd: app, env, stdio: ["ignore", "inherit", "inherit"] },
);
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => server.kill(s));
server.on("exit", (code) => process.exit(code ?? 0));

for (let i = 0; i < 120; i++) {
  await new Promise((r) => setTimeout(r, 250));
  if (
    await fetch(`${at}/api/items`).then(
      (r) => r.ok,
      () => false,
    )
  ) {
    console.log(`› The library is at ${at}`);
    console.log(`› Its data and its two keys are in ${state} (keys.env: the upload key, and the owner's setup code)`);
    break;
  }
}
