#!/usr/bin/env node
// `pnpm library:start`: the whole library on this computer, at http://localhost:4600, with its previews on
// http://127.0.0.1:4600. Cloudflare's own runtime runs it, with a database and files kept in one folder here. Nothing is
// sent anywhere, and signing in is a stand-in page where you pick who you are.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { app, bin, buildSite, env, installed, run } from "./tools.mjs";

const option = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const state = path.resolve(option("state") ?? path.join(os.homedir(), ".pivot-library-local"));
const port = Number(option("port") ?? 4600);

installed();

fs.mkdirSync(state, { recursive: true, mode: 0o700 });
const keys = path.join(state, "keys.env");
if (!fs.existsSync(keys))
  fs.writeFileSync(
    keys,
    `UPLOAD_KEY=${randomBytes(24).toString("base64url")}\nOWNER_SETUP_CODE=${randomBytes(9).toString("base64url")}\n`,
    { mode: 0o600 },
  );

if (!process.argv.includes("--built")) buildSite();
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
