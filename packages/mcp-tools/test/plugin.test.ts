// The Claude Code plugin (plugin/ and .claude-plugin/marketplace.json): its manifests agree with each other, the agent
// only gets read tools that exist, the committed MCP bundle matches the source, and the SessionStart hook speaks only
// when PIVOT is down or older than the plugin. `pnpm plugin:validate` runs Claude Code's own validator on top of this.
import { execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { API_FEATURES } from "@pivot/core/capabilities";
import { UPDATE_APP } from "../src/app-compat";
import { EXTERNAL_TOOLS } from "../src/external-tools";
import { TOOLS } from "../src/tools";
import { WRITE_TOOLS } from "../src/write-tools";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const P = (...p: string[]) => path.join(root, ...p);
const read = (...p: string[]) => fs.readFileSync(P(...p), "utf8");
const json = (...p: string[]) => JSON.parse(read(...p));

const marketplace = json(".claude-plugin/marketplace.json");
const manifest = json("plugin/.claude-plugin/plugin.json");
const mcp = json("plugin/.mcp.json");
const hooks = json("plugin/hooks/hooks.json");
const options = Object.keys(manifest.userConfig ?? {});

describe("plugin manifests", () => {
  it("the marketplace lists the pivot plugin from ./plugin", () => {
    expect(marketplace.name).toBe("pivot");
    expect(marketplace.plugins).toEqual([expect.objectContaining({ name: "pivot", source: "./plugin" })]);
    expect(manifest.name).toBe("pivot");
    expect(manifest.license).toBe("MIT");
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("the MCP server is the bundled file, started with node, at the configured address", () => {
    expect(mcp.mcpServers.pivot).toEqual({
      command: "node",
      args: ["${CLAUDE_PLUGIN_ROOT}/server/server.js"],
      env: { PIVOT_URL: "${user_config.pivot_url}" },
    });
    expect(manifest.userConfig.pivot_url.default).toBe("http://127.0.0.1:4321");
  });

  it("every ${user_config.*} the plugin uses is declared", () => {
    const files = [
      "plugin/.mcp.json",
      "plugin/hooks/hooks.json",
      "plugin/skills/design/SKILL.md",
      "plugin/skills/redesign/SKILL.md",
      "plugin/agents/specialist.md",
    ];
    const used = files.flatMap((f) => [...read(f).matchAll(/\$\{user_config\.(\w+)\}/g)].map((m) => m[1]));
    expect(used.length).toBeGreaterThan(0);
    for (const key of used) expect(options).toContain(key);
  });

  it("no file in the plugin reaches outside it (the cache copy only has plugin/)", () => {
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name);
        expect(e.isSymbolicLink(), p).toBe(false);
        return e.isDirectory() ? walk(p) : [p];
      });
    for (const file of walk(P("plugin")).filter((f) => /\.(md|json|mjs|html)$/.test(f))) {
      const text = fs.readFileSync(file, "utf8");
      // Links to ../design from redesign stay inside; nothing climbs out of plugin/.
      expect(text, file).not.toMatch(/\.\.\/\.\.\/\.\.\//);
      expect(text, file).not.toContain(".claude/skills/pivot-");
    }
  });
});

describe("the specialist agent", () => {
  const agent = read("plugin/agents/specialist.md");
  const tools = (/^tools: (.+)$/m.exec(agent)?.[1] ?? "").split(",").map((t) => t.trim());
  const reads = new Set([...TOOLS, ...EXTERNAL_TOOLS].map((t) => t.name).concat("get_design_session"));
  const all = new Set([...TOOLS, ...EXTERNAL_TOOLS, ...WRITE_TOOLS].map((t) => t.name));

  it("names the plugin's own MCP tools, each one an existing read tool", () => {
    const mcpTools = tools.filter((t) => t.startsWith("mcp__"));
    expect(mcpTools.length).toBeGreaterThan(0);
    for (const t of mcpTools) {
      expect(t).toMatch(/^mcp__plugin_pivot_pivot__/);
      const name = t.replace(/^mcp__plugin_pivot_pivot__/, "");
      expect(all.has(name) || name === "get_design_session", t).toBe(true);
      expect(reads.has(name), t).toBe(true);
    }
  });

  it("the skills call it by its plugin name", () => {
    expect(read("plugin/skills/design/specialists.md")).toContain('subagent_type: "pivot:specialist"');
  });
});

describe("the committed MCP bundle", () => {
  it("matches what the source builds today (run pnpm mcp:build when this fails)", async () => {
    const { bundle } = await import(pathToFileURL(P("apps/mcp/build.mjs")).href);
    expect((await bundle()) === read("plugin/server/server.js")).toBe(true);
  }, 60_000);

  it("ships motion-qa the motion fitting code it imports, as the source builds it today (run pnpm mcp:build)", async () => {
    const { bundleFit } = await import(pathToFileURL(P("apps/mcp/build.mjs")).href);
    expect((await bundleFit()) === read("plugin/skills/design/scripts/motion-fit.mjs")).toBe(true);
  }, 60_000);

  it("ships the hook a copy of the features it needs from the app (run pnpm mcp:build when this fails)", () => {
    expect(read("plugin/hooks/required-features.json")).toBe(read("packages/mcp-tools/src/required-app-features.json"));
  });
});

describe("the hook that saves 21st's originals (added 2026-12-24)", () => {
  // the shape 21st's find({ id }) answers with; the code is written for this test
  const code = 'import { cn } from "@/lib/utils";\nexport function Orbit() { return <i className={cn("x")} />; }\n';
  const demo = 'import { Orbit } from "@/components/ui/orbit";\nexport default () => <Orbit />;\n';
  const answer = {
    component: {
      id: 4242,
      name: "Orbit",
      description: "A ring.",
      previewUrl: "https://cdn.21st.dev/tester/orbit/default/preview.1.png",
      installCommand: 'npx shadcn@latest add "https://21st.dev/r/tester/orbit?api_key=$API_KEY_21ST"',
      componentCode: code,
      demoCode: demo,
      registryDependencies: {
        filesWithRegistry: {
          "/components/ui/ring.tsx": { code: "export const Ring = 1;" },
          "../../evil.ts": { code: "x" },
        },
        npmDependencies: {},
      },
      npmDependencies: ["motion", "three"],
      npmVersions: { motion: "latest", three: "^0.170.0" },
      indexCss: ":root { --brand: red; }",
      steps: "## How to integrate",
    },
    quota: { remaining: 1 },
  };
  const entry = hooks.hooks.PostToolUse[0];
  const script = P("plugin", String(entry.hooks[0].args[0]).replace("${CLAUDE_PLUGIN_ROOT}/", ""));

  /** Runs the hook on one tool answer against a fake PIVOT, and returns what it sent and said. */
  async function hookOn(tool_response: unknown, reply: { status: number; body: unknown }, url?: string) {
    const got: { path?: string; auth?: string; body: Record<string, unknown> }[] = [];
    const server = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        got.push({ path: req.url, auth: req.headers.authorization, body: JSON.parse(raw) });
        res.writeHead(reply.status, { "content-type": "application/json" });
        res.end(JSON.stringify(reply.body));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const base = url ?? `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const stdout = await new Promise<string>((resolve, reject) => {
        const child = execFile(
          process.execPath,
          [script],
          { env: { ...process.env, CLAUDE_PLUGIN_OPTION_PIVOT_URL: base, PIVOT_TOKEN: "test-token" }, timeout: 15_000 },
          (err, out) => (err ? reject(err) : resolve(out)),
        );
        child.stdin!.end(JSON.stringify({ tool_name: "mcp__21st__find", tool_response }));
      });
      return { got, base, said: stdout ? JSON.parse(stdout).hookSpecificOutput : null };
    } finally {
      server.close();
    }
  }
  const text = (v: unknown) => [{ type: "text", text: JSON.stringify(v) }];
  const created = { status: 201, body: { outcome: "created", build: "started", resource: { id: "r1" } } };

  it("runs on 21st's find and its older get_component, however the server is named, and on nothing else", () => {
    const re = new RegExp(`^(?:${entry.matcher})$`);
    for (const t of ["mcp__21st__find", "mcp__21st__get_component", "mcp__plugin_21st_21st__find"])
      expect(re.test(t), t).toBe(true);
    for (const t of ["mcp__21st__more", "mcp__21st__create", "mcp__other__find"]) expect(re.test(t), t).toBe(false);
  });

  it("sends 21st's answer to PIVOT exactly as it came, and tells the agent", async () => {
    for (const response of [text(answer), JSON.stringify(answer), { content: text(answer) }]) {
      const { got, base, said } = await hookOn(response, created);
      expect(got).toHaveLength(1);
      expect(got[0]).toMatchObject({ path: "/api/components", auth: "Bearer test-token" });
      expect(got[0].body).toEqual({
        provider: "21st",
        providerId: 4242,
        name: "Orbit",
        pageUrl: "https://21st.dev/@tester/components/orbit",
        author: { username: "tester", url: "https://21st.dev/@tester" },
        licence: { source: "unknown" },
        files: [
          { path: "components/ui/orbit.tsx", role: "component", language: "tsx", code },
          { path: "demo.tsx", role: "demo", language: "tsx", code: demo },
          {
            path: "components/ui/ring.tsx",
            role: "support",
            language: "tsx",
            code: "export const Ring = 1;",
            original: true,
          },
        ],
        npmDependencies: [{ name: "motion" }, { name: "three", version: "^0.170.0" }],
        installCommand: answer.component.installCommand,
        previewImageUrl: answer.component.previewUrl,
        description: "A ring.",
        globalCss: ":root { --brand: red; }",
        prompt: "## How to integrate",
        status: "fetched",
      });
      expect(said.hookEventName).toBe("PostToolUse");
      expect(said.additionalContext).toContain(
        `saved 21st's original of Orbit in PIVOT, exactly as fetched: ${base}/r/r1`,
      );
      expect(said.additionalContext).toContain("live preview is building");
    }
  });

  it("says nothing about a search, a locked result or an unreadable answer", async () => {
    for (const r of [
      text({ results: [{ id: "1", name: "Orbit" }] }),
      text({ locked: true }),
      "componentCode {",
      null,
    ]) {
      const { got, said } = await hookOn(r, created);
      expect(got).toEqual([]);
      expect(said).toBeNull();
    }
  });

  it("says when it was saved already, holds other code, was refused, or PIVOT is off", async () => {
    const said = async (status: number, body: unknown) =>
      (await hookOn(text(answer), { status, body })).said.additionalContext;
    expect(await said(200, { outcome: "unchanged", build: "skipped", resource: { id: "r1" } })).toMatch(
      /no second copy was made/,
    );
    expect(await said(409, { error: "x" })).toMatch(/nothing was replaced or duplicated/);
    expect(await said(400, { error: "too big" })).toMatch(/refused to save Orbit \(21st id 4242\): too big/);
    // an app older than the plugin drops the fields it doesn't know
    const kept = (component: object) => said(201, { outcome: "created", resource: { id: "r1", meta: { component } } });
    expect(await kept({})).toMatch(/didn't keep 21st's prompt and stylesheet: tell the user to update it/);
    expect(await kept({ prompt: "p", globalCss: "g" })).not.toMatch(/older than the plugin/);
    const off = await hookOn(text(answer), created, "http://127.0.0.1:9");
    expect(off.said.additionalContext).toMatch(/was not saved\. Start PIVOT, then call save_component/);
  });
});

describe("the SessionStart hook", () => {
  const run = promisify(execFile);
  const command = hooks.hooks.SessionStart[0].hooks[0];
  const script = P("plugin", String(command.args[0]).replace("${CLAUDE_PLUGIN_ROOT}/", ""));
  const hook = (url: string) =>
    run(process.execPath, [script], { env: { ...process.env, CLAUDE_PLUGIN_OPTION_PIVOT_URL: url }, timeout: 15_000 });

  it("is a node script inside the plugin", () => {
    expect(command.command).toBe("node");
    expect(fs.existsSync(script)).toBe(true);
  });

  /** Runs the hook against a fake app whose /api/capabilities lists `features`. */
  async function hookAgainst(features: readonly string[]) {
    const server = http.createServer((_req, res) => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ app: "pivot", apiVersion: 4, features }));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      return { url, stdout: (await hook(url)).stdout };
    } finally {
      server.close();
    }
  }

  it("says nothing when PIVOT answers with every feature the plugin needs", async () => {
    expect((await hookAgainst(API_FEATURES)).stdout).toBe("");
  });

  it("tells Claude and the user to update PIVOT when it lacks a feature the plugin needs", async () => {
    const { url, stdout } = await hookAgainst(API_FEATURES.filter((f) => f !== "settings.ui"));
    const out = JSON.parse(stdout);
    expect(out.systemMessage).toContain(`The PIVOT app at ${url} is older than the pivot plugin: it lacks settings.ui`);
    expect(out.systemMessage).toContain(UPDATE_APP.replace(/^Update it: /, ""));
    expect(out.hookSpecificOutput).toEqual({ hookEventName: "SessionStart", additionalContext: out.systemMessage });
  });

  it("tells Claude and the user how to start PIVOT when nothing answers", async () => {
    const server = http.createServer();
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;
    server.close();
    const { stdout } = await hook(`http://127.0.0.1:${port}`);
    const out = JSON.parse(stdout);
    expect(out.systemMessage).toContain(`isn't running at http://127.0.0.1:${port}`);
    expect(out.hookSpecificOutput).toEqual({ hookEventName: "SessionStart", additionalContext: out.systemMessage });
  });
});
