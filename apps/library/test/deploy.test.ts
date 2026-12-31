import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
// @ts-expect-error a script of its own, in plain JavaScript
import { configFor, problems, readSettings, SECRETS } from "../scripts/settings.mjs";

const app = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const GOOD = {
  SITE_URL: "https://example.com",
  PREVIEW_URL: "https://designs.example.com",
  OWNER: "github:12345",
  OPERATOR: "Someone",
  CONTACT: "hello@example.com",
  OPEN: "",
  D1_DATABASE_ID: "3f2b8c1e-0000-4000-8000-000000000000",
  KV_NAMESPACE_ID: "0123456789abcdef0123456789abcdef",
  GITHUB_CLIENT_ID: "gh-id",
  GITHUB_CLIENT_SECRET: "SECRET-gh",
  GOOGLE_CLIENT_ID: "go-id",
  GOOGLE_CLIENT_SECRET: "SECRET-go",
  UPLOAD_KEY: "SECRET-upload-key-long-enough",
  OWNER_SETUP_CODE: "SECRET-setup",
};
const local = {
  name: "pivot-library",
  main: "worker/index.ts",
  assets: { directory: "dist" },
  d1_databases: [{ binding: "DB", database_name: "pivot-library", database_id: "local", migrations_dir: "migrations" }],
  r2_buckets: [],
  kv_namespaces: [{ binding: "OAUTH_KV", id: "local" }],
  vars: { LOCAL: "1", OPEN: "1" },
};

test("complete settings are accepted; each wrong one is named, and no secret is repeated", () => {
  expect(problems(GOOD)).toEqual([]);
  const bad: [string, string][] = [
    ["SITE_URL", "http://example.com"],
    ["SITE_URL", "https://example.com/"],
    ["PREVIEW_URL", "https://example.com"],
    ["OWNER", "local:owner"],
    ["CONTACT", "me"],
    ["OPEN", "yes"],
    ["D1_DATABASE_ID", "local"],
    ["KV_NAMESPACE_ID", ""],
    ["UPLOAD_KEY", "SECRET"],
    ["GOOGLE_CLIENT_SECRET", ""],
  ];
  for (const [k, v] of bad) {
    const said = problems({ ...GOOD, [k]: v });
    expect(said, `${k}=${v}`).toHaveLength(1);
    expect(said[0]).toContain(k);
    expect(said[0]).not.toContain("SECRET-");
  }
});

test("the real configuration has no stand-in accounts, no secret and no other address, and is closed unless told", () => {
  const c = configFor(local, GOOD);
  expect(c.vars.LOCAL).toBeUndefined();
  expect(c.vars.OPEN).toBe("");
  expect(configFor(local, { ...GOOD, OPEN: "1" }).vars.OPEN).toBe("1");
  expect(c).toMatchObject({ workers_dev: false, preview_urls: false });
  expect(c.routes.map((r: { pattern: string }) => r.pattern)).toEqual(["example.com", "designs.example.com"]);
  expect(JSON.stringify(c)).not.toContain("SECRET-");
  expect(JSON.stringify(c)).not.toContain('"local"');
  for (const k of SECRETS) expect(JSON.stringify(c)).not.toContain(k);
});

test("the first run makes a private settings file with two keys; the next says what is missing and sends nothing", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "library-"));
  const file = path.join(dir, "new/site.env");
  const go = () =>
    spawnSync("node", [path.join(app, "scripts/deploy.mjs"), "--settings", file], { encoding: "utf8", input: "" });
  expect(go().status).toBe(0);
  expect(fs.statSync(file).mode & 0o777).toBe(0o600);
  const made = readSettings(fs.readFileSync(file, "utf8"));
  expect(made.UPLOAD_KEY.length).toBeGreaterThan(24);
  const again = go();
  expect(again.status).toBe(1);
  expect(again.stderr).toContain("OWNER has to be");
  expect(again.stderr + again.stdout).not.toContain(made.UPLOAD_KEY);
  fs.rmSync(dir, { recursive: true });
});
