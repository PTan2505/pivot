// The command people copy: `npx pivot-take <link>#<sha256> [folder]` (N1: nothing but the design's own files is written).
import fs from "node:fs/promises";
import { createServer, type Server } from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { zipFiles } from "@pivot/core/zip";
import { sha } from "./site";
// @ts-expect-error -- plain JavaScript, published as it is
import { take, unzip } from "../take/take.mjs";

const files = [
  { path: "package.json", data: Buffer.from('{"name":"tidewell"}\n') },
  { path: "src/pages/home.tsx", data: Buffer.from("export const Home = () => null;\n".repeat(40)) },
];
let server: Server;
let at = "";
let answer: { status: number; body: Buffer | string };
let cwd = "";

beforeAll(async () => {
  server = createServer((_, res) => {
    res.writeHead(answer.status, { "content-disposition": 'attachment; filename="tidewell.zip"' });
    res.end(answer.body);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  at = `http://127.0.0.1:${(server.address() as { port: number }).port}/get/token`;
});
afterAll(() => new Promise((r) => server.close(r)));
beforeEach(async () => {
  cwd = await fs.mkdtemp(path.join(os.tmpdir(), "pivot-take-"));
  answer = { status: 200, body: zipFiles(files) };
});

it("writes the design into a new folder named after it, byte for byte", async () => {
  const got = await take(`${at}#${sha(answer.body)}`, undefined, cwd);
  expect(got).toEqual({ dir: path.join(cwd, "tidewell"), files: 2 });
  for (const f of files) expect(await fs.readFile(path.join(cwd, "tidewell", f.path))).toEqual(f.data);
});

it("writes nothing when the download isn't what was published", async () => {
  await expect(take(`${at}#${"0".repeat(64)}`, undefined, cwd)).rejects.toThrow("Nothing was written");
  expect(await fs.readdir(cwd)).toEqual([]);
});

it("leaves a folder with files in it alone", async () => {
  await fs.mkdir(path.join(cwd, "app"));
  await fs.writeFile(path.join(cwd, "app/mine.txt"), "mine");
  await expect(take(`${at}#${sha(answer.body)}`, "app", cwd)).rejects.toThrow("Name another folder");
  expect(await fs.readdir(path.join(cwd, "app"))).toEqual(["mine.txt"]);
});

it("says what the library said when the link has run out, and asks for the whole command", async () => {
  answer = { status: 410, body: '{"error":"This link has run out."}' };
  await expect(take(`${at}#${"0".repeat(64)}`, undefined, cwd)).rejects.toThrow("This link has run out.");
  await expect(take(at, undefined, cwd)).rejects.toThrow("Copy the whole command");
});

it("refuses a zip that would write outside its folder", () => {
  for (const name of ["../out.txt", "/etc/out.txt", "a/../../out.txt", "C:\\out.txt"]) {
    const zip = zipFiles([{ path: "x".repeat(Buffer.byteLength(name)), data: Buffer.from("x") }]);
    const bad = Buffer.from(zip.toString("latin1").replaceAll("x".repeat(name.length), name), "latin1");
    expect(() => unzip(bad), name).toThrow("outside its folder");
  }
});
