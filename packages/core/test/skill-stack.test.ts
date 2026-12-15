import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ruleLabel, skillFrontmatter } from "../src/skill-labels";

let tmp: string;
let skillsDir: string;
let stack: typeof import("../src/skill-stack");
let design: typeof import("../src/design");
let db: typeof import("../src/db/client");

const skillMd = (name: string, description = `${name} skill`) =>
  `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name}\n`;

async function writeSkill(dir: string, content: string) {
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, "SKILL.md"), content);
}

beforeAll(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "pivot-stack-"));
  skillsDir = path.join(tmp, "skills");
  const pluginsDir = path.join(tmp, "plugins");
  Object.assign(process.env, {
    PIVOT_DATA_DIR: path.join(tmp, "data"),
    PIVOT_MIGRATIONS_DIR: path.resolve(__dirname, "../src/db/migrations"),
    CLAUDE_SKILLS_DIR: skillsDir,
    CLAUDE_PLUGINS_DIR: pluginsDir,
    AGENTS_SKILL_LOCK: path.join(tmp, "skill-lock.json"),
  });
  delete process.env.DATABASE_URL;

  await writeSkill(path.join(skillsDir, "ui-ux-pro-max"), skillMd("ui-ux-pro-max", "UX patterns"));
  await writeSkill(path.join(skillsDir, "frontend-design"), skillMd("frontend-design"));
  await writeSkill(path.join(skillsDir, "gsap-core"), skillMd("gsap-core"));
  await writeSkill(path.join(skillsDir, "emil-design-eng"), skillMd("emil-design-eng", "Motion by Emil"));
  await writeSkill(path.join(skillsDir, "brand-voice"), skillMd("brand-voice"));
  // a skill behind a symlink, as `skills` installs them
  await writeSkill(path.join(tmp, "agents", "animate"), skillMd("animate"));
  await fs.symlink(path.join(tmp, "agents", "animate"), path.join(skillsDir, "animate"));

  const plugin = async (name: string, skills: string[]) => {
    const root = path.join(pluginsDir, "cache", name, name, "1.0.0");
    await fs.mkdir(path.join(root, ".claude-plugin"), { recursive: true });
    await fs.writeFile(path.join(root, ".claude-plugin", "plugin.json"), JSON.stringify({ name }));
    for (const s of skills) await writeSkill(path.join(root, "skills", s), skillMd(s));
    return root;
  };
  const impeccable = await plugin("impeccable", ["impeccable"]);
  const pivot = await plugin("pivot", ["design", "redesign"]);
  await fs.writeFile(
    path.join(pluginsDir, "installed_plugins.json"),
    JSON.stringify({
      plugins: {
        "impeccable@impeccable": [{ scope: "user", installPath: impeccable }],
        "pivot@pivot": [{ scope: "user", installPath: pivot }],
      },
    }),
  );

  stack = await import("../src/skill-stack");
  design = await import("../src/design");
  db = await import("../src/db/client");
});

afterAll(async () => {
  await db.closeDb();
  await fs.rm(tmp, { recursive: true, force: true });
});

describe("what PIVOT reads without asking", () => {
  it("reads name and description from plain, quoted and block frontmatter", () => {
    expect(skillFrontmatter(skillMd("a", "plain words"))).toEqual({ name: "a", description: "plain words" });
    expect(skillFrontmatter("---\nname: \"b\"\ndescription: 'It''s quoted'\n---\n")).toEqual({
      name: "b",
      description: "It's quoted",
    });
    expect(skillFrontmatter("---\nname: c\ndescription: >\n  folded\n  text\nlicense: MIT\n---\n")).toEqual({
      name: "c",
      description: "folded text",
    });
    expect(skillFrontmatter("---\ndescription: |\n  line one\n  line two\n---\n").description).toBe(
      "line one\nline two",
    );
    expect(skillFrontmatter("no frontmatter")).toEqual({});
  });

  it("labels the skills it knows by name, and no others", () => {
    expect(ruleLabel("ui-ux-pro-max")?.label).toBe("ux");
    expect(ruleLabel("design-taste-frontend-v1")?.label).toBe("visual");
    expect(ruleLabel("animate")?.label).toBe("motion");
    expect(ruleLabel("impeccable:impeccable")?.label).toBe("qa");
    expect(ruleLabel("gsap-scrolltrigger")?.label).toBe("reference");
    for (const n of ["copywriting", "copy-editing", "design:ux-copy", "humanizer:humanizer", "tone-of-voice-acme"])
      expect(ruleLabel(n)?.label, n).toBe("copy");
    expect(ruleLabel("pivot:design")?.label).toBe("other");
    expect(ruleLabel("claude-seo:seo-audit")?.label).toBe("other");
    // a plugin named after a known skill doesn't make its other skills that role
    expect(ruleLabel("impeccable:impeccable-asset-producer")).toBeNull();
    expect(ruleLabel("emil-design-eng")).toBeNull();
    expect(ruleLabel("figma:figma-use")).toBeNull();
  });
});

describe("sync and labels", () => {
  it("syncs global and plugin skills, labels the known ones and lists the rest", async () => {
    const r = await stack.syncDesignSkills();
    expect(r.added).toBe(9);
    expect(r.needsLabel.map((s) => s.name).sort()).toEqual(["brand-voice", "emil-design-eng"]);
    const all = await stack.listDesignSkills();
    const by = (n: string) => all.find((s) => s.name === n)!;
    expect(by("animate")).toMatchObject({ label: "motion", origin: "global", labelSource: "rule" });
    expect(by("animate").path).toBe(await fs.realpath(path.join(tmp, "agents", "animate")));
    expect(by("impeccable:impeccable")).toMatchObject({ label: "qa", origin: "plugin" });
    expect(by("pivot:design").label).toBe("other");
    expect(by("ui-ux-pro-max").description).toBe("UX patterns");
    expect(await stack.lastSyncedAt()).toBe(r.syncedAt);

    const again = await stack.syncDesignSkills();
    expect([again.added, again.updated, again.missing]).toEqual([0, 0, 0]);
  });

  it("takes Claude Code's labels once, never over the owner's, and only fixed labels", async () => {
    const res = await stack.classifySkills([
      { name: "emil-design-eng", label: "motion", reason: "Motion craft." },
      { name: "brand-voice", label: "unclassified", reason: "?" },
      { name: "nope", label: "ux", reason: "?" },
    ]);
    expect(res.labelled).toEqual([{ name: "emil-design-eng", project: "", label: "motion" }]);
    expect(res.skipped.map((s) => s.name)).toEqual(["brand-voice", "nope"]);

    const brand = (await stack.listDesignSkills()).find((s) => s.name === "brand-voice")!;
    await stack.setSkillLabel(brand.id, "other");
    const again = await stack.classifySkills([{ name: "brand-voice", label: "visual", reason: "guess" }]);
    expect(again.labelled).toEqual([]);
    expect(again.skipped[0].why).toMatch(/owner/);
    expect((await stack.syncDesignSkills()).needsLabel).toEqual([]);
  });

  it("offers a skill again when its SKILL.md changes after Claude Code labelled it, and keeps the owner's", async () => {
    await writeSkill(path.join(skillsDir, "emil-design-eng"), skillMd("emil-design-eng", "Now about colour"));
    await writeSkill(path.join(skillsDir, "brand-voice"), skillMd("brand-voice", "Changed"));
    const r = await stack.syncDesignSkills();
    expect(r.updated).toBe(2);
    expect(r.needsLabel.map((s) => s.name)).toEqual(["emil-design-eng"]);
    const all = await stack.listDesignSkills();
    expect(all.find((s) => s.name === "emil-design-eng")).toMatchObject({ label: "motion", stale: true });
    expect(all.find((s) => s.name === "brand-voice")).toMatchObject({ label: "other", labelSource: "owner" });
    await stack.classifySkills([{ name: "emil-design-eng", label: "motion", reason: "Still motion." }]);
    expect((await stack.syncDesignSkills()).needsLabel).toEqual([]);
  });

  it("marks a removed skill missing, never deleting it, and brings it back", async () => {
    await fs.rename(path.join(skillsDir, "frontend-design"), path.join(tmp, "frontend-design"));
    expect((await stack.syncDesignSkills()).missing).toBe(1);
    expect((await stack.listDesignSkills()).find((s) => s.name === "frontend-design")?.missing).toBe(true);
    await fs.rename(path.join(tmp, "frontend-design"), path.join(skillsDir, "frontend-design"));
    await stack.syncDesignSkills();
    expect((await stack.listDesignSkills()).find((s) => s.name === "frontend-design")?.missing).toBe(false);
  });

  it("keeps a project's own skills to that project", async () => {
    const r = await stack.syncDesignSkills({
      projectSkills: {
        project: "shop",
        skills: [
          { name: "shop-look", description: "Our house style", hash: "h1" },
          { name: "impeccable", description: "a local copy", hash: "h2" },
        ],
      },
    });
    expect(r.needsLabel.map((s) => s.name)).toEqual(["shop-look"]);
    expect((await stack.listDesignSkills({ project: "other" })).some((s) => s.name === "shop-look")).toBe(false);
    await stack.classifySkills([{ name: "shop-look", project: "shop", label: "visual", reason: "House style." }]);
    expect((await stack.listDesignSkills({ project: "shop" })).find((s) => s.name === "shop-look")?.labelSource).toBe(
      "claude",
    );
  });
});

describe("stacks", () => {
  it("resolves the built-in skills until a stack says otherwise", async () => {
    const r = await stack.resolveStack();
    expect(r.roles.map((x) => [x.role, x.skill, x.from])).toEqual([
      ["ux", "ui-ux-pro-max", "built-in"],
      ["visual", "design-taste-frontend", "built-in"],
      ["motion", "animate", "built-in"],
      ["qa", "impeccable", "built-in"],
      ["copy", "copywriting", "built-in"],
    ]);
    // Taste, impeccable and copywriting aren't installed under these names here
    expect(r.roles.map((x) => x.installed)).toEqual([true, false, true, false, false]);
  });

  it("refuses a skill that isn't labelled for the role, so a role holds one skill of its kind", async () => {
    await expect(stack.setStack({ scope: "default", roles: { visual: "animate" } })).rejects.toThrow(
      /isn't labelled for the visual role/,
    );
    await expect(stack.setStack({ scope: "default", roles: { visual: "shop-look" } })).rejects.toThrow(
      /isn't labelled/,
    );
    await expect(stack.setStack({ scope: "project", key: "", roles: {} })).rejects.toThrow(/project/);
    const d = await stack.setStack({
      scope: "default",
      roles: { visual: "frontend-design", motion: "emil-design-eng", qa: "impeccable:impeccable", bogus: "x" },
    });
    expect(d.roles).toEqual({ visual: "frontend-design", motion: "emil-design-eng", qa: "impeccable:impeccable" });
  });

  it("lets a project override roles with its own skills, and a session override both", async () => {
    await stack.setStack({ scope: "project", key: "shop", roles: { visual: "shop-look", ux: "none" } });
    const p = await stack.resolveStack({ targetProject: "shop" });
    expect(p.roles.map((x) => [x.role, x.skill, x.from, x.installed])).toEqual([
      ["ux", null, "project", false],
      ["visual", "shop-look", "project", true],
      ["motion", "emil-design-eng", "default", true],
      ["qa", "impeccable:impeccable", "default", true],
      ["copy", "copywriting", "built-in", false],
    ]);
    expect(p.roles[1].origin).toBe("project");

    const { sessionId } = await design.saveDesignBrief({
      title: "Checkout",
      targetProject: "shop",
      milestone: "initial",
      markdown: "## Requirements\n",
    });
    await expect(stack.setSessionStack(sessionId, { roles: { ux: "ui-ux-pro-max" }, userWords: " " })).rejects.toThrow(
      /user's answer/,
    );
    const chosen = await stack.setSessionStack(sessionId, {
      roles: { ux: "ui-ux-pro-max", motion: "animate" },
      userWords: "ux pro max, and animate for motion",
    });
    expect(chosen.userWords).toBe("ux pro max, and animate for motion");
    const s = await stack.resolveStack({ sessionId });
    expect(s.targetProject).toBe("shop");
    expect(s.roles.map((x) => [x.skill, x.from])).toEqual([
      ["ui-ux-pro-max", "session"],
      ["shop-look", "project"],
      ["animate", "session"],
      ["impeccable:impeccable", "default"],
      ["copywriting", "built-in"],
    ]);
    expect((await design.getDesignSession(sessionId))?.stack?.roles).toEqual({
      ux: "ui-ux-pro-max",
      motion: "animate",
    });

    // another project can't use shop's skill
    await expect(stack.setStack({ scope: "project", key: "blog", roles: { visual: "shop-look" } })).rejects.toThrow();
  });

  it("says a chosen skill that went missing isn't installed, rather than switching it", async () => {
    await fs.rename(path.join(skillsDir, "emil-design-eng"), path.join(tmp, "emil-design-eng"));
    await stack.syncDesignSkills();
    const motion = (await stack.resolveStack()).roles.find((r) => r.role === "motion")!;
    expect([motion.skill, motion.installed]).toEqual(["emil-design-eng", false]);
    await fs.rename(path.join(tmp, "emil-design-eng"), path.join(skillsDir, "emil-design-eng"));
    await stack.syncDesignSkills();
  });

  it("lists the stacks and the projects the owner designs for; an empty override is removed", async () => {
    const st = await stack.getStacks();
    expect(st.default.roles.visual).toBe("frontend-design");
    expect(st.projects.map((p) => p.key)).toEqual(["shop"]);
    expect(st.knownProjects).toContain("shop");
    await stack.setStack({ scope: "project", key: "shop", roles: {} });
    expect((await stack.getStacks()).projects).toEqual([]);
  });

  it("restores a backup's stacks and labels without overwriting what is here", async () => {
    await stack.restoreStackRows({
      designStacks: [
        { scope: "default", key: "", roles: { ux: "none" } },
        { scope: "project", key: "blog", roles: { qa: "impeccable", junk: 1 } },
        { scope: "weird", key: "", roles: {} },
      ],
      designSkills: [
        { name: "frontend-design", origin: "global", project: "", label: "ux", labelSource: "owner" },
        { name: "old-skill", origin: "global", project: "", label: "motion", labelSource: "owner" },
        { name: "../evil", origin: "global", label: "ux" },
        { name: "x", origin: "nowhere", label: "ux" },
      ],
    });
    const st = await stack.getStacks();
    expect(st.default.roles.visual).toBe("frontend-design");
    expect(st.projects).toEqual([expect.objectContaining({ key: "blog", roles: { qa: "impeccable" } })]);
    const all = await stack.listDesignSkills();
    expect(all.find((s) => s.name === "frontend-design")?.label).toBe("visual");
    expect(all.find((s) => s.name === "old-skill")).toMatchObject({ label: "motion", missing: true });
    expect(all.some((s) => s.name === "../evil" || s.name === "x")).toBe(false);
  });
});
