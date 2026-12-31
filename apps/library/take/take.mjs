#!/usr/bin/env node
// `npx pivot-take <personal link>#<sha256> [folder]`: downloads one design of PIVOT's library, checks that it is exactly
// the zip that was published, and unpacks it into a new folder. It runs nothing of the design and changes nothing else.
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { inflateRawSync } from "node:zlib";

const MAX = 50 * 1024 * 1024;

/** The files of a zip. Every size and place in it is checked, and a file can only land inside the folder. */
export function unzip(zip) {
  const wrong = () => new Error("The zip can't be read.");
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw wrong();
  const files = [];
  let total = 0;
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw wrong();
    const how = zip.readUInt16LE(at + 10);
    const packed = zip.readUInt32LE(at + 20);
    const size = zip.readUInt32LE(at + 24);
    const [name, extra, note] = [28, 30, 32].map((o) => zip.readUInt16LE(at + o));
    const from = zip.readUInt32LE(at + 42);
    const file = zip.toString("utf8", at + 46, at + 46 + name);
    at += 46 + name + extra + note;
    if (file.endsWith("/")) continue;
    const parts = file.split("/");
    if (/[\\:\0]/.test(file) || path.isAbsolute(file) || parts.some((p) => !p || p === "." || p === ".."))
      throw new Error(`The zip holds a file outside its folder: ${file}`);
    total += size;
    if (total > MAX) throw new Error("The zip is larger than a design can be.");
    const start = from + 30 + zip.readUInt16LE(from + 26) + zip.readUInt16LE(from + 28);
    const body = zip.subarray(start, start + packed);
    const data = how === 0 ? body : how === 8 ? inflateRawSync(body, { maxOutputLength: size || 1 }) : null;
    if (!data || data.length !== size) throw wrong();
    files.push({ path: file, data });
  }
  return files;
}

async function empty(dir) {
  const there = await fs.readdir(dir).catch((e) => {
    if (e.code === "ENOENT") return [];
    throw e;
  });
  return !there.length;
}

export async function take(arg, folder, cwd = process.cwd()) {
  const [link, sha] = String(arg ?? "").split("#");
  if (!/^https?:\/\//.test(link) || !/^[0-9a-f]{64}$/.test(sha ?? ""))
    throw new Error("Copy the whole command from the library: a link, a # and 64 letters and numbers.");
  const res = await fetch(link).catch(() => {
    throw new Error("The library didn't answer. Check your connection and run it again.");
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `The library answered ${res.status}.`);
  const zip = Buffer.from(await res.arrayBuffer());
  if (createHash("sha256").update(zip).digest("hex") !== sha)
    throw new Error("The download isn't the design that was published. Nothing was written; copy the command again.");
  const files = unzip(zip);
  const named = res.headers.get("content-disposition")?.match(/filename="([a-z0-9-]+)\.zip"/)?.[1] ?? "pivot-design";
  const dir = path.resolve(cwd, folder ?? named);
  if (!(await empty(dir)))
    throw new Error(`${path.relative(cwd, dir) || "."} has files in it. Name another folder at the end.`);
  for (const f of files) {
    const to = path.join(dir, ...f.path.split("/"));
    await fs.mkdir(path.dirname(to), { recursive: true });
    await fs.writeFile(to, f.data);
  }
  return { dir, files: files.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(await fs.realpath(process.argv[1])).href) {
  try {
    const { dir, files } = await take(process.argv[2], process.argv[3]);
    const to = path.relative(process.cwd(), dir) || ".";
    console.log(
      `${files} files are in ${to}\n\n  cd ${to}\n  npm ci\n  npm run dev\n\nREADME.md says how it is built.`,
    );
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
