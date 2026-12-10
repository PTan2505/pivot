// The package.json a preview build writes: react and react-dom move together, so npm can always resolve them.
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { prepare } from "../src/build-page";

const root = await fs.mkdtemp(path.join(os.tmpdir(), "pivot-build-deps-"));
afterAll(() => fs.rm(root, { recursive: true, force: true }));

const FILES = [{ path: "demo.tsx", role: "demo", language: "tsx", code: "export default () => null;\n" }];

async function depsOf(deps: { name: string; version?: string }[], opts: { react?: boolean } = {}) {
  const dir = path.join(root, String(Math.random()).slice(2));
  await prepare(dir, FILES, deps, opts);
  return JSON.parse(await fs.readFile(path.join(dir, "package.json"), "utf8")).dependencies as Record<string, string>;
}

describe("react and react-dom in a preview build", () => {
  it("uses ^19 for both when the component names neither", async () => {
    expect(await depsOf([{ name: "motion" }])).toMatchObject({ react: "^19", "react-dom": "^19", motion: "latest" });
  });

  it("gives react-dom the version a component pins react to, and the other way round", async () => {
    expect(await depsOf([{ name: "react", version: "19.3.0" }])).toMatchObject({
      react: "19.3.0",
      "react-dom": "19.3.0",
    });
    expect(await depsOf([{ name: "react-dom", version: "18.3.1" }])).toMatchObject({
      react: "18.3.1",
      "react-dom": "18.3.1",
    });
  });

  it("adds neither to a build without React", async () => {
    const deps = await depsOf([], { react: false });
    expect(deps.react).toBeUndefined();
    expect(deps["react-dom"]).toBeUndefined();
  });
});
