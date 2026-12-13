import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  cleanRepos,
  guessPlacement,
  normaliseRemote,
  placeLoneRepos,
  repoFrom,
  type PlacementGuess,
} from "../src/design-repos";

let tmp: string;
let design: typeof import("../src/design");
let projects: typeof import("../src/design-projects");
let db: typeof import("../src/db/client");

beforeAll(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "pivot-design-projects-")));
  Object.assign(process.env, {
    PIVOT_DATA_DIR: path.join(tmp, "data"),
    PIVOT_MIGRATIONS_DIR: path.resolve(__dirname, "../src/db/migrations"),
  });
  delete process.env.DATABASE_URL;
  design = await import("../src/design");
  projects = await import("../src/design-projects");
  db = await import("../src/db/client");
});

afterAll(async () => {
  await db.closeDb();
  await fs.rm(tmp, { recursive: true, force: true });
});

async function folder(...parts: string[]) {
  const p = path.join(tmp, "work", ...parts);
  await fs.mkdir(p, { recursive: true });
  return p;
}

const brief = (input: Partial<Parameters<typeof import("../src/design").saveDesignBrief>[0]>) =>
  design.saveDesignBrief({ title: "Design", milestone: "initial", markdown: `## ${Math.random()}`, ...input });

const WEBSITE = { remote: "github.com/viliha/website" };
const CONSOLE = { remote: "github.com/viliha/console" };

describe("repo remotes", () => {
  it("names one repo the same over SSH, HTTPS, with credentials, a port or .git", () => {
    for (const url of [
      "git@github.com:viliha/website.git",
      "https://github.com/viliha/website.git",
      "https://user:ghp_secret@github.com/Viliha/Website",
      "ssh://git@github.com:22/viliha/website.git/",
      "git+ssh://git@github.com/viliha/website",
    ])
      expect(normaliseRemote(url), url).toBe("github.com/viliha/website");
    expect(normaliseRemote("git@gitlab.example.com:group/sub/app.git")).toBe("gitlab.example.com/group/sub/app");
    // what the MCP server sends is already normalised
    expect(normaliseRemote("github.com/viliha/website")).toBe("github.com/viliha/website");
  });

  it("refuses what isn't a remote", () => {
    for (const url of [
      "",
      "/Users/me/repo",
      "../repo",
      "file:///Users/me/repo",
      "https://github.com/a b/c",
      "javascript:alert(1)",
    ])
      expect(normaliseRemote(url), url).toBeNull();
  });

  it("never keeps credentials", () => {
    expect(JSON.stringify(repoFrom({ remote: "https://x-access-token:ghs_abc@github.com/o/r.git" }))).not.toMatch(
      /ghs_|token/,
    );
  });

  it("falls back to the folder name, and cleans what the app is sent", () => {
    expect(repoFrom({ folder: "Website" })).toEqual({ key: "local:website", name: "Website" });
    expect(repoFrom({ remote: "/not/a/remote", folder: "console-401" })).toEqual({
      key: "local:console-401",
      name: "console-401",
    });
    expect(
      cleanRepos([
        { key: "github.com/viliha/website", name: "anything" },
        { remote: "git@github.com:viliha/website.git" },
        { key: "local:Console" },
        { name: "\u0000" },
        { key: "not a remote" },
      ]),
    ).toEqual([
      { key: "github.com/viliha/website", name: "website", remote: "github.com/viliha/website" },
      { key: "local:console", name: "Console" },
    ]);
    expect(() => cleanRepos(Array.from({ length: 13 }, (_, i) => ({ name: `r${i}` })))).toThrow(/At most 12/);
  });
});

describe("guessing where old sessions belong", () => {
  const names = (g: PlacementGuess) => [g.project, g.repos.map((r) => r.name)];

  it("reads the old free text", () => {
    expect(names(guessPlacement("viliha/website"))).toEqual(["viliha", ["website"]]);
    expect(names(guessPlacement("viliha/console"))).toEqual(["viliha", ["console"]]);
    expect(names(guessPlacement("rainbow/apps/web/penguin"))).toEqual(["rainbow", ["rainbow"]]);
    expect(names(guessPlacement("rainbow (apps/web/penguin)"))).toEqual(["rainbow", ["rainbow"]]);
    expect(names(guessPlacement("rainbow (apps/web/penguin) + peacock"))).toEqual(["rainbow", ["rainbow", "peacock"]]);
    expect(names(guessPlacement("stan-bag (PIVOT, apps/web)"))).toEqual(["pivot", ["pivot"]]);
    expect(names(guessPlacement("pivot (PIVOT, apps/web + apps/extension + MCP)"))).toEqual(["pivot", ["pivot"]]);
    expect(names(guessPlacement("odin-admin (new project; tokens from ODIN design system v2.1 / odin-web)"))).toEqual([
      "odin-admin",
      ["odin-admin"],
    ]);
    expect(names(guessPlacement(""))).toEqual([null, []]);
  });

  it("puts a lone repo name in the one project that has a repo of that name", () => {
    const placed = placeLoneRepos(["viliha/website", "website", "console", "odin-web"].map(guessPlacement));
    expect(placed.map((g) => g.project)).toEqual(["viliha", "viliha", "console", "odin-web"]);
    expect(
      placed.map((g) => !!g.fromRepoName),
      "only the lone name was guessed from the repo",
    ).toEqual([false, true, false, false]);
  });
});

describe("design projects", () => {
  it("knows a folder by its real path, and makes a project named after it", async () => {
    const viliha = await folder("viliha");
    await fs.symlink(viliha, path.join(tmp, "work", "viliha-link"));
    const a = await projects.resolveDesignProject(viliha);
    expect(a).toMatchObject({ name: "viliha" });
    expect(await projects.resolveDesignProject(path.join(tmp, "work", "viliha-link"))).toEqual(a);
    expect(await projects.resolveDesignProject(`${viliha}/`)).toEqual(a);
    expect(await projects.findDesignProject(path.join(tmp, "work", "viliha-link"))).toEqual(a);
    // a folder inside it belongs to it too, without becoming one of its folders
    const website = await folder("viliha", "website");
    expect(await projects.resolveDesignProject(website)).toEqual(a);
    expect((await projects.listDesignProjects()).find((p) => p.id === a!.id)?.paths).toEqual([viliha]);
    // what can't be a project's folder
    expect(await projects.resolveDesignProject("relative/viliha")).toBeNull();
    expect(await projects.resolveDesignProject("/")).toBeNull();
    expect(await projects.resolveDesignProject(os.homedir())).toBeNull();
  });

  it("opens sessions in the folder's project with their repos, and shows one in every repo it lists", async () => {
    const viliha = await folder("viliha");
    const site = await brief({ title: "Navbar", workspace: viliha, repos: [WEBSITE] });
    const shell = await brief({ title: "Shared shell", workspace: viliha, repos: [WEBSITE, CONSOLE] });
    const project = (await projects.findDesignProject(viliha))!;
    const s = (await design.getDesignSession(site.sessionId))!;
    expect(s.project).toEqual(project);
    expect(s.repos).toEqual([
      { key: "github.com/viliha/website", name: "website", remote: "github.com/viliha/website" },
    ]);

    const ids = async (filter: Parameters<typeof design.listDesignSessions>[0]) =>
      (await design.listDesignSessions(filter)).map((x) => x.id);
    expect(await ids({ projectId: project.id, repo: "website" })).toEqual([shell.sessionId, site.sessionId]);
    expect(await ids({ projectId: project.id, repo: "CONSOLE" })).toEqual([shell.sessionId]);

    // continuing a session adds the repos the build reached
    await design.saveDesignBrief({
      sessionId: site.sessionId,
      title: "",
      milestone: "approved",
      markdown: "## Approved",
      workspace: viliha,
      repos: [CONSOLE],
    });
    expect((await design.getDesignSession(site.sessionId))!.repos.map((r) => r.name)).toEqual(["website", "console"]);

    // the owner renames the project; later sessions from the folder still join it
    await projects.renameDesignProject(project.id, "ODIN");
    const later = await brief({ workspace: viliha, repos: [CONSOLE] });
    expect((await design.getDesignSession(later.sessionId))!.project).toEqual({ id: project.id, name: "ODIN" });
    const listed = (await projects.listDesignProjects()).find((p) => p.id === project.id)!;
    expect(listed).toMatchObject({ name: "ODIN", paths: [viliha], sessionCount: 3 });
    expect(listed.repos.map((r) => r.name).sort()).toEqual(["console", "website"]);
  });

  it("keeps a placed session where it is when it is continued from another folder", async () => {
    const one = await folder("one");
    const two = await folder("two");
    const s = await brief({ workspace: one });
    await design.saveDesignBrief({
      sessionId: s.sessionId,
      title: "",
      milestone: "approved",
      markdown: "# A",
      workspace: two,
    });
    expect((await design.getDesignSession(s.sessionId))!.project?.name).toBe("one");
  });

  it("files old sessions: suggestions, a folderless project the folder later joins, and repos by remote", async () => {
    const old = await brief({ targetProject: "acme/website" });
    const lone = await brief({ targetProject: "website" });
    const none = await brief({});
    expect(
      (await design.getDesignSession(old.sessionId))!.project,
      "a session without a workspace stays Unsorted",
    ).toBeNull();
    const unsorted = (await design.listDesignSessions({ unsorted: true })).map((x) => x.id);
    expect(unsorted).toEqual(expect.arrayContaining([old.sessionId, lone.sessionId, none.sessionId]));

    const suggestions = await projects.suggestDesignPlacements();
    const of = (id: string) => suggestions.find((x) => x.sessionId === id)!;
    expect(of(old.sessionId)).toMatchObject({
      project: "acme",
      projectId: null,
      repos: [{ key: "local:website" }],
      fromRepoName: false,
    });
    expect(of(lone.sessionId)).toMatchObject({ project: "acme", fromRepoName: true });
    expect(of(none.sessionId)).toMatchObject({ project: null, repos: [] });

    // the owner confirms: a project with no folder yet
    const acme = await projects.createDesignProject("acme");
    await projects.placeDesignSession(old.sessionId, { projectId: acme.id, repos: of(old.sessionId).repos });
    await projects.placeDesignSession(lone.sessionId, { projectId: acme.id, repos: of(lone.sessionId).repos });
    expect((await projects.suggestDesignPlacements()).map((x) => x.sessionId)).not.toContain(old.sessionId);

    // a Claude Code session opened in a folder of that name takes that project, and its remote replaces the folder name
    const folderAcme = await folder("elsewhere", "acme");
    const fresh = await brief({ workspace: folderAcme, repos: [{ remote: "git@github.com:acme/website.git" }] });
    expect((await design.getDesignSession(fresh.sessionId))!.project?.id).toBe(acme.id);
    for (const id of [old.sessionId, lone.sessionId])
      expect((await design.getDesignSession(id))!.repos).toEqual([
        { key: "github.com/acme/website", name: "website", remote: "github.com/acme/website" },
      ]);

    // back to Unsorted
    await projects.placeDesignSession(lone.sessionId, { projectId: null });
    expect((await design.getDesignSession(lone.sessionId))!.project).toBeNull();

    // Undo of a project made by mistake: only an empty one, with no folder, is removed
    const mistake = await projects.createDesignProject("mistake");
    await projects.placeDesignSession(none.sessionId, { projectId: mistake.id });
    await expect(projects.deleteEmptyDesignProject(mistake.id)).rejects.toThrow(/Only an empty project/);
    await projects.placeDesignSession(none.sessionId, { projectId: null });
    await projects.deleteEmptyDesignProject(mistake.id);
    expect((await projects.listDesignProjects()).map((x) => x.id)).not.toContain(mistake.id);
    await expect(projects.deleteEmptyDesignProject(acme.id), "a project with a folder stays").rejects.toThrow(
      /Only an empty project/,
    );
    await expect(projects.placeDesignSession(lone.sessionId, { projectId: "nope" })).rejects.toThrow(
      /No design project/,
    );
  });

  it("merges one project into another: sessions and folders move, the emptied project goes", async () => {
    const a = await folder("merge-a");
    const b = await folder("merge-b");
    const sa = await brief({ workspace: a });
    const sb = await brief({ workspace: b });
    const pa = (await projects.findDesignProject(a))!;
    const pb = (await projects.findDesignProject(b))!;
    await expect(projects.mergeDesignProject(pa.id, pa.id)).rejects.toThrow(/itself/);
    await projects.mergeDesignProject(pa.id, pb.id);
    expect((await design.getDesignSession(sa.sessionId))!.project?.id).toBe(pb.id);
    expect((await design.getDesignSession(sb.sessionId))!.project?.id).toBe(pb.id);
    expect((await projects.findDesignProject(a))?.id).toBe(pb.id);
    expect((await projects.listDesignProjects()).some((p) => p.id === pa.id)).toBe(false);
    await expect(projects.renameDesignProject(pa.id, "x")).rejects.toThrow(/No design project/);
    await expect(projects.renameDesignProject(pb.id, "  ")).rejects.toThrow(/needs a name/);
  });
});
