import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { DesignSessionDTO } from "@pivot/core/types";
import { reposFor, sessionFolder } from "../src/local-repos";
import type { PivotSource, PivotWriter } from "../src/source";
import { runTool } from "../src/tools";
import { WRITE_TOOLS } from "../src/write-tools";

const SID = "11111111-2222-4333-8444-555555555555";
const tool = (name: string) => WRITE_TOOLS.find((t) => t.name === name)!;
const t = (r: { content: { type: string; text?: string }[] }) => r.content.map((c) => c.text ?? "").join("\n");

// A git hook in a worktree (pre-push runs these tests) sets GIT_DIR: with it, the `git init` below would write into the
// real repository's config instead of the temporary folder.
for (const name of Object.keys(process.env)) if (name.startsWith("GIT_")) delete process.env[name];

let tmp: string;
let viliha: string;

function gitRepo(dir: string, remote?: string) {
  execFileSync("git", ["init", "-q", dir]);
  if (remote) execFileSync("git", ["-C", dir, "remote", "add", "origin", remote]);
}

beforeAll(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "pivot-mcp-projects-")));
  viliha = path.join(tmp, "viliha");
  await fs.mkdir(path.join(viliha, "notes"), { recursive: true });
  gitRepo(path.join(viliha, "website"), "https://x-access-token:ghs_secret@github.com/Viliha/website.git");
  gitRepo(path.join(viliha, "console"), "git@github.com:viliha/console.git");
  gitRepo(path.join(viliha, "console-401"), "git@github.com:viliha/console.git");
  gitRepo(path.join(viliha, "draft"));
  await fs.mkdir(path.join(viliha, "website", "src"), { recursive: true });
});

afterAll(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

afterEach(() => {
  delete process.env.PIVOT_WORKSPACE;
});

const reader: PivotSource = {
  search: async () => ({ results: [], total: 0, nextCursor: null, sort: "relevance" }),
  getResource: async () => null,
  listTags: async () => [],
  listCollections: async () => [],
  counts: async () => ({}),
  listSources: async () => [],
  agentImage: async () => ({ data: Buffer.alloc(0), mimeType: "image/jpeg", width: 0, height: 0 }),
  agentSlices: async () => ({ slices: [], total: 0, pageWidth: 0, pageHeight: 0 }),
};

function source(over: Partial<PivotWriter> = {}) {
  const calls: { method: string; args: unknown[] }[] = [];
  const rec =
    <T>(method: string, value: T) =>
    async (...args: unknown[]) => {
      calls.push({ method, args });
      return value;
    };
  const writer: PivotWriter = {
    saveDesignBrief: rec("saveDesignBrief", {
      sessionId: SID,
      snapshotId: "s1",
      created: true,
      duplicate: false,
      project: { id: "p1", name: "ODIN" },
      repos: [
        { key: "github.com/viliha/website", name: "website", remote: "github.com/viliha/website" },
        { key: "github.com/viliha/console", name: "console", remote: "github.com/viliha/console" },
      ],
    }),
    recordDesignDecision: rec("recordDesignDecision", { id: "d1" }),
    saveDesignMockups: rec("saveDesignMockups", { round: 1, ids: [], created: true }),
    appUrl: "http://127.0.0.1:4321",
    getDesignSession: rec("getDesignSession", null),
    setDesignStatus: rec("setDesignStatus", null as never),
    listDesignSessions: rec("listDesignSessions", []),
    addSuggestions: rec("addSuggestions", { added: [], skipped: [] }),
    annotate: rec("annotate", { line: "" }),
    saveReference: rec("saveReference", { id: SID, path: "", title: "" }),
    ...over,
  };
  for (const [k, v] of Object.entries(over))
    if (typeof v === "function")
      (writer as unknown as Record<string, unknown>)[k] = async (...args: unknown[]) => {
        calls.push({ method: k, args });
        return (v as (...a: unknown[]) => unknown)(...args);
      };
  return { src: { ...reader, ...writer }, calls };
}

describe("the session's folder and repos", () => {
  it("is the folder the server runs in (or PIVOT_WORKSPACE), never home or the root", () => {
    process.env.PIVOT_WORKSPACE = viliha;
    expect(sessionFolder()).toBe(viliha);
    process.env.PIVOT_WORKSPACE = os.homedir();
    expect(sessionFolder()).toBeNull();
    process.env.PIVOT_WORKSPACE = "/";
    expect(sessionFolder()).toBeNull();
  });

  it("names each repo by its remote, without credentials, and two clones as one", async () => {
    const { repos, skipped } = await reposFor(viliha, [
      "website/src",
      "console",
      "console-401",
      "draft",
      "notes",
      "gone",
    ]);
    expect(repos).toEqual([
      { key: "github.com/viliha/website", name: "website", remote: "github.com/viliha/website" },
      { key: "github.com/viliha/console", name: "console", remote: "github.com/viliha/console" },
      { key: "local:draft", name: "draft" },
      { key: "local:notes", name: "notes" },
    ]);
    expect(skipped).toEqual(["gone"]);
    expect(JSON.stringify(repos)).not.toContain("ghs_secret");
  });

  it("defaults to the repo the folder is in, or none", async () => {
    expect((await reposFor(path.join(viliha, "website", "src"))).repos.map((r) => r.name)).toEqual(["website"]);
    expect((await reposFor(viliha)).repos).toEqual([]);
    expect((await reposFor(null)).repos).toEqual([]);
  });
});

describe("save_design_brief files the session", () => {
  it("sends the session's folder and the repos named, and says where it was filed", async () => {
    process.env.PIVOT_WORKSPACE = viliha;
    const { src, calls } = source();
    const res = await runTool(tool("save_design_brief"), src, {
      milestone: "initial",
      title: "Shared shell",
      markdown: "## Requirements",
      repoPaths: ["website", "console"],
    });
    expect(calls[0].args[0]).toMatchObject({
      workspace: viliha,
      repos: [{ name: "website" }, { name: "console" }],
    });
    expect(calls[0].args[0]).not.toHaveProperty("repoPaths");
    expect(t(res)).toMatch(/Filed under ODIN › website, console\./);
  });

  it("adds only the repos named when continuing, and reports a path it can't find", async () => {
    process.env.PIVOT_WORKSPACE = viliha;
    const { src, calls } = source();
    await runTool(tool("save_design_brief"), src, { sessionId: SID, milestone: "approved", title: "x", markdown: "y" });
    expect(calls[0].args[0]).toMatchObject({ workspace: viliha });
    expect(calls[0].args[0]).not.toHaveProperty("repos");
    const res = await runTool(tool("save_design_brief"), src, {
      sessionId: SID,
      milestone: "approved",
      title: "x",
      markdown: "z",
      repoPaths: ["gone"],
    });
    expect(t(res)).toMatch(/Not found, so not added as repos: gone/);
  });

  it("says nothing about filing when the app is from before projects", async () => {
    process.env.PIVOT_WORKSPACE = viliha;
    const { src } = source({
      saveDesignBrief: async () => ({ sessionId: SID, snapshotId: "s1", created: true, duplicate: false }),
    });
    const res = await runTool(tool("save_design_brief"), src, { milestone: "initial", title: "x", markdown: "y" });
    expect(t(res)).not.toMatch(/Filed|filed/);
  });
});

const session = (id: string, title: string, over: Partial<DesignSessionDTO>): DesignSessionDTO => ({
  id,
  title,
  targetProject: "",
  project: null,
  repos: [],
  surface: "",
  status: "done",
  approvalResetAt: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-10T00:00:00.000Z",
  ...over,
});
const ODIN = { id: "p1", name: "ODIN" };
const WEBSITE = { key: "github.com/viliha/website", name: "website", remote: "github.com/viliha/website" };
const CONSOLE = { key: "github.com/viliha/console", name: "console", remote: "github.com/viliha/console" };
const SESSIONS = [
  session("a", "Navbar", { project: ODIN, repos: [WEBSITE] }),
  session("b", "Shared shell", { project: ODIN, repos: [WEBSITE, CONSOLE] }),
  session("c", "Old pricing", {}),
  session("d", "Detail page", { project: { id: "p2", name: "rainbow" }, repos: [] }),
];

describe("get_design_session lists by project and repo", () => {
  it("lists this folder's project by default, by repo, a session in two repos under both", async () => {
    process.env.PIVOT_WORKSPACE = viliha;
    const { src, calls } = source({
      findDesignProject: async () => ODIN,
      listDesignSessions: async () => SESSIONS.slice(0, 2),
    });
    const text = t(await runTool(tool("get_design_session"), src, {}));
    expect(calls.find((c) => c.method === "findDesignProject")?.args).toEqual([viliha]);
    expect(calls.find((c) => c.method === "listDesignSessions")?.args[0]).toMatchObject({ projectId: "p1" });
    expect(text).toContain("Sessions of ODIN (this folder's project)");
    const lines = text.split("\n");
    expect(lines.slice(1)).toEqual([
      "ODIN",
      "  website",
      "    1. Navbar — done — 2026-12-10 (id a)",
      "    2. Shared shell — done — 2026-12-10 — also in console (id b)",
      "  console",
      "    2. Shared shell — done — 2026-12-10 — also in website (id b)",
    ]);
  });

  it("lists every project with allProjects, Unsorted last, and every project when the folder has none yet", async () => {
    process.env.PIVOT_WORKSPACE = viliha;
    const { src, calls } = source({
      findDesignProject: async () => null,
      listDesignSessions: async () => SESSIONS,
    });
    const all = t(await runTool(tool("get_design_session"), src, { allProjects: true }));
    expect(calls.some((c) => c.method === "findDesignProject")).toBe(false);
    expect(all.split("\n").filter((l) => !l.startsWith(" "))).toEqual([
      "ODIN",
      "rainbow",
      "Unsorted (not filed in a project)",
    ]);
    expect(all).toContain("  (no repo)\n    4. Detail page");
    const here = t(await runTool(tool("get_design_session"), src, {}));
    expect(here).toMatch(/No session was filed under this folder \(.*viliha\) yet; every project's sessions:/);
  });

  it("passes a repo filter, and lists flat for an app from before projects", async () => {
    process.env.PIVOT_WORKSPACE = viliha;
    const { src, calls } = source({
      findDesignProject: async () => ODIN,
      listDesignSessions: async () => [SESSIONS[1]],
    });
    const text = t(await runTool(tool("get_design_session"), src, { repo: "CONSOLE" }));
    expect(calls.find((c) => c.method === "listDesignSessions")?.args[0]).toMatchObject({
      projectId: "p1",
      repo: "CONSOLE",
    });
    // only that repo's heading, even for a session in two repos
    expect(text.split("\n").slice(1)).toEqual([
      "ODIN",
      "  console",
      "    1. Shared shell — done — 2026-12-10 — also in website (id b)",
    ]);

    const old = SESSIONS.map(({ project: _p, repos: _r, ...rest }) => rest) as DesignSessionDTO[];
    const legacy = source({ findDesignProject: async () => undefined, listDesignSessions: async () => old });
    const flat = t(await runTool(tool("get_design_session"), legacy.src, {}));
    expect(flat.split("\n")[0]).toBe("1. Navbar — done — 2026-12-10 (id a)");
  });
});
