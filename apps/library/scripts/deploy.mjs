#!/usr/bin/env node
// `pnpm library:deploy`: puts the library on its real address, for its owner to run. It asks before anything leaves this
// computer. `--check` only says what is missing and packs the server without sending it.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { configFor, problems, readSettings, SECRETS } from "./settings.mjs";
import { app, bin, buildSite, env, installed } from "./tools.mjs";

const at = process.argv.indexOf("--settings");
const file = path.resolve(at > 0 ? process.argv[at + 1] : path.join(os.homedir(), ".pivot-library/site.env"));
const check = process.argv.includes("--check");

if (!fs.existsSync(file)) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const text = fs
    .readFileSync(path.join(app, "site.env.example"), "utf8")
    .replace(/^UPLOAD_KEY=$/m, `UPLOAD_KEY=${randomBytes(24).toString("base64url")}`)
    .replace(/^OWNER_SETUP_CODE=$/m, `OWNER_SETUP_CODE=${randomBytes(9).toString("base64url")}`);
  fs.writeFileSync(file, text, { mode: 0o600 });
  console.log(`› Made ${file}\n  Fill it in as docs/hosted-library-guide.md says, then run this again.`);
  process.exit(0);
}

const settings = readSettings(fs.readFileSync(file, "utf8"));
const wrong = problems(settings);
if (wrong.length) {
  console.error(`› ${file} isn't ready:\n${wrong.map((w) => `  - ${w}`).join("\n")}`);
  process.exit(1);
}
installed();

const folder = path.join(app, ".wrangler");
const config = path.join(folder, "site.json");
fs.mkdirSync(folder, { recursive: true });
const local = JSON.parse(
  fs
    .readFileSync(path.join(app, "wrangler.jsonc"), "utf8")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/,(\s*[}\]])/g, "$1"),
);
fs.writeFileSync(config, JSON.stringify(configFor(local, settings), null, 2));
buildSite();

if (check) {
  const r = spawnSync(bin("wrangler"), ["deploy", "--config", config, "--dry-run"], {
    cwd: app,
    env,
    stdio: "inherit",
  });
  if (r.status) process.exit(r.status);
  console.log("› The settings are complete and the server packs. Nothing was sent.");
  process.exit(0);
}

console.log(`
› About to put the library online, in the Cloudflare account wrangler is signed in to:
  the site       ${settings.SITE_URL}
  the previews   ${settings.PREVIEW_URL}
  who gets in    ${settings.OPEN === "1" ? "EVERYONE" : `only ${settings.OWNER}; everyone else reads "Not open yet"`}
  It brings the database up to date, sends the server and pages, and sets the four secrets.`);
if (!process.stdin.isTTY) {
  console.error("› Run it in a terminal: it asks before it goes on.");
  process.exit(1);
}
const ask = createInterface({ input: process.stdin, output: process.stdout });
const { host } = new URL(settings.SITE_URL);
const said = await ask.question(`› Type ${host} to go on: `);
ask.close();
if (said.trim() !== host) {
  console.log("› Nothing was sent.");
  process.exit(1);
}

const online = { ...process.env, WRANGLER_SEND_METRICS: "false" };
const go = (args) =>
  spawnSync(bin("wrangler"), [...args, "--config", config], { cwd: app, env: online, stdio: "inherit" }).status;
const secrets = path.join(folder, "secrets.json");
let status = 1;
try {
  // JSON: in an .env file wrangler would read a $ in a secret as another variable
  fs.writeFileSync(secrets, JSON.stringify(Object.fromEntries(SECRETS.map((k) => [k, settings[k]]))), { mode: 0o600 });
  status =
    go(["d1", "migrations", "apply", local.d1_databases[0].database_name, "--remote"]) ||
    go(["deploy", "--secrets-file", secrets]);
} finally {
  fs.rmSync(secrets, { force: true });
}
if (status) {
  console.error("› It stopped there. What was finished stays; run it again once the reason above is gone.");
  process.exit(1);
}
console.log(`› Online: ${settings.SITE_URL}`);
