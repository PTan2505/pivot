// `pivot-studio add <name>`: writes a design or component saved in PIVOT into the current project, whatever it is
// written in, or with --project as a project of its own that runs. It copies files and prints what is left to do; it installs nothing and never replaces a file that differs.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_PORT, loadEnvFile, resolveDataDir } from "./paths.mjs";
import { pivotAt } from "./start.mjs";

const inside = (root, p) => p === root || p.startsWith(root.endsWith(path.sep) ? root : root + path.sep);

/** A relative path with nothing in it that leaves the folder. PIVOT checks this on saving; it is checked again here. */
export function safePath(rel) {
  return (
    typeof rel === "string" &&
    rel.length > 0 &&
    rel.length <= 300 &&
    !/[\\\0]/.test(rel) &&
    !path.isAbsolute(rel) &&
    !/^[a-z]:/i.test(rel) &&
    rel.split("/").every((part) => part && part !== "." && part !== ".." && part !== ".git" && part !== "node_modules")
  );
}

/** The nearest folder of `p` that exists, as its real path: a linked folder can't carry a file out of the project. */
function realParent(p) {
  for (let dir = path.dirname(p); ; dir = path.dirname(dir)) {
    if (fs.existsSync(dir)) return fs.realpathSync(dir);
    if (path.dirname(dir) === dir) return dir;
  }
}

/** Checks every target first. Any file there with other content, or any link, and nothing is written. */
export function writeAll(dir, files, project) {
  const same = [];
  const differ = [];
  const todo = [];
  const root = path.resolve(dir);
  const real = fs.realpathSync(project);
  for (const f of files) {
    if (!safePath(f.path))
      throw new Error(`${JSON.stringify(f.path)} isn't a path inside the folder. Nothing was written.`);
    const target = path.join(root, f.path);
    if (!inside(root, target) || !inside(real, realParent(target)))
      throw new Error(`${f.path} would be written outside ${project}. Nothing was written.`);
    const stat = fs.lstatSync(target, { throwIfNoEntry: false });
    if (!stat) todo.push({ target, f });
    else if (stat.isFile() && fs.readFileSync(target).equals(f.data)) same.push(f.path);
    else differ.push(f.path);
  }
  if (differ.length) return { written: [], same, differ };
  for (const { target, f } of todo) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, f.data, { flag: "wx" });
  }
  return { written: todo.map((t) => t.f.path), same, differ };
}

export async function add(
  { name, dir, port, dataDir, project: asProject },
  { cwd = process.cwd(), env = process.env, log = console.log, fetchImpl = fetch } = {},
) {
  if (!name) throw new Error("Which one? Usage: pivot-studio add <name> [--project] [--dir <folder>]");
  const scoped = { ...env };
  loadEnvFile(path.join(resolveDataDir(dataDir, env), ".env"), scoped);
  const url = `http://127.0.0.1:${port || scoped.PORT || DEFAULT_PORT}`;
  if (!(await pivotAt(url, fetchImpl)))
    throw new Error(`PIVOT isn't running at ${url}. Start it with \`npx pivot-studio\`, then run this again.`);
  const res = await fetchImpl(`${url}/api/add?name=${encodeURIComponent(name)}`);
  const item = await res.json().catch(() => null);
  if (res.status === 409 && item?.matches)
    throw new Error(
      [
        item.error,
        ...item.matches.map((m) => `  ${m.id}  ${m.title} (${m.type === "component" ? "component" : "design"})`),
      ].join("\n"),
    );
  if (!res.ok || !item?.files)
    throw new Error(item?.error ?? "This PIVOT can't do that yet: update it (npx pivot-studio@latest) and restart it.");

  if (asProject && !item.project)
    throw new Error(
      `${item.title} can't run by itself yet, so it can't be a project of its own: its page in PIVOT says what it lacks. Without --project its files are copied as they are.`,
    );
  const files = [...item.files, ...(asProject ? item.project : [])].map((f) => ({
    path: f.path,
    data: Buffer.from(f.code, "utf8"),
  }));
  for (const a of item.assets ?? []) {
    const got = await fetchImpl(`${url}/api/assets/${encodeURIComponent(a.assetId)}`);
    const data = got.ok ? Buffer.from(await got.arrayBuffer()) : null;
    if (!data || crypto.createHash("sha256").update(data).digest("hex") !== a.sha256)
      throw new Error(`${a.path} couldn't be read from PIVOT as it was saved. Nothing was written.`);
    files.push({ path: a.path, data });
  }

  // its own folder, so its paths still point at each other and nothing lands on the project's own index.html
  const rel = dir ?? (asProject ? item.name : path.join("pivot", item.name));
  const target = path.resolve(cwd, rel);
  if (!inside(path.resolve(cwd), target)) throw new Error(`--dir must be a folder inside ${cwd}. Nothing was written.`);
  const { written, same, differ } = writeAll(target, files, cwd);
  if (differ.length)
    throw new Error(
      `Nothing was written: these files are already there with other content.\n${differ.map((p) => `  ${path.join(rel, p)}`).join("\n")}\nMove them, or choose another folder with --dir.`,
    );

  log(`› ${item.title} → ${rel}`);
  for (const p of written) log(`  + ${p}`);
  if (same.length) log(`  ${same.length} already there, unchanged`);
  if (asProject) {
    log(`\nNext:\n  cd ${rel}\n  npm install\n  npm run dev`);
    return 0;
  }
  const next = [
    ...(item.packages?.length
      ? [`npm install ${item.packages.map((p) => (p.version ? `${p.name}@${p.version}` : p.name)).join(" ")}`]
      : []),
    ...(item.registry?.length ? [`shadcn registry items: ${item.registry.join(", ")}`] : []),
    ...(item.steps ?? []),
  ];
  if (next.length) log(["", "Next, by hand:", ...next.map((s) => `  - ${s}`)].join("\n"));
  if (item.credit) log(`\n${item.credit}`);
  if (item.warning) log(`\n! ${item.warning}`);
  return 0;
}
