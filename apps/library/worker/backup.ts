// The nightly copy of the database (S6): one SQL file a day in the private bucket, which one command puts back
// (docs/hosted-library-guide.md). Cloudflare keeps its own history of a few days; this one is a file the owner can take home.
import { DAY, type Env } from "./env";
import { sqlOf } from "./sql";

export const KEPT_DAYS = 14;
const FOLDER = "backup/";
/** Parents before children. Sessions, links and questions to a passkey are left out: they are over in days or minutes. */
const TABLES = ["users", "passkeys", "items", "versions", "copies", "connections", "log"];

/** Writes today's file and removes the ones past their days. Returns the file's name. */
export async function backup(env: Env, now = Date.now()): Promise<string> {
  // one batch is one moment of the database, so no row names another that isn't there
  const all = await env.DB.batch<Record<string, string | number | null>>(
    TABLES.map((t) => env.DB.prepare(`SELECT * FROM ${t} ORDER BY rowid`)),
  );
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const sql =
    `-- PIVOT library, ${new Date(now).toISOString()}. Replaces what the tables hold.\n` +
    [...TABLES]
      .reverse()
      .map((t) => `DELETE FROM ${t};\n`)
      .join("") +
    TABLES.map((t, i) => sqlOf(t, all[i].results)).join("");
  const name = `${FOLDER}${day(now)}.sql`;
  await env.FILES.put(name, sql, { httpMetadata: { contentType: "application/sql" } });
  const { objects } = await env.FILES.list({ prefix: FOLDER });
  const old = objects.filter((o) => o.key < `${FOLDER}${day(now - (KEPT_DAYS - 1) * DAY)}`).map((o) => o.key);
  if (old.length) await env.FILES.delete(old);
  return name;
}

/** The owner reads about a night without a copy on the Log page. */
export const backupFailed = (env: Env) =>
  env.DB.prepare("INSERT INTO log (at, what, name, note) VALUES (?, 'backup-failed', 'Nightly backup', ?)")
    .bind(Date.now(), "Nothing was saved tonight. The Worker's log in Cloudflare says why.")
    .run();
