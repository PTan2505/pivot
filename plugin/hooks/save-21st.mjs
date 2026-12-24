#!/usr/bin/env node
// PostToolUse hook on 21st.dev's `find` (and its older `get_component`): when the answer holds a component's code, saves
// that answer in PIVOT exactly as it came: component, demo, support files, stylesheet, prompt, dependencies. The agent
// never retypes the code, so what PIVOT keeps is 21st's original and not a version adapted to a project (a long answer
// reaches the agent cut short, but reaches this hook whole). It sends only to the user's own PIVOT, fetches nothing from
// 21st, and says what happened. A search answer has no code and is ignored. Never fails the tool call.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const base = (process.env.CLAUDE_PLUGIN_OPTION_PIVOT_URL || "http://127.0.0.1:4321").replace(/\/+$/, "");

/** PIVOT's own API token, read as the MCP server reads it. */
function token() {
  if (process.env.PIVOT_TOKEN) return process.env.PIVOT_TOKEN.trim();
  const dir = process.env.PIVOT_DATA_DIR?.replace(/^~(?=$|\/)/, os.homedir()) || path.join(os.homedir(), ".pivot");
  try {
    return fs.readFileSync(path.join(dir, "api-token"), "utf8").trim();
  } catch {
    return "";
  }
}

const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v) => (typeof v === "string" && v.trim() ? v : undefined);
const parse = (s) => {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
};

/** The component in an MCP answer (text blocks, a JSON string, or structured content), or null when it holds no code. */
function componentIn(answer, depth = 0) {
  if (depth > 4 || !answer) return null;
  if (typeof answer === "string")
    return answer.includes("componentCode") ? componentIn(parse(answer), depth + 1) : null;
  if (Array.isArray(answer)) {
    for (const part of answer) {
      const c = componentIn(part?.type === "text" ? part.text : null, depth + 1);
      if (c) return c;
    }
    return null;
  }
  if (!isObject(answer)) return null;
  if (str(answer.componentCode)) return answer;
  return (
    componentIn(answer.component, depth + 1) ??
    componentIn(answer.structuredContent, depth + 1) ??
    componentIn(answer.content, depth + 1)
  );
}

const language = (file) => file.split(".").pop().toLowerCase();
/** A path PIVOT takes: relative to the project, no way out of it. */
const relative = (p) => {
  const clean = p.replace(/^(?:\.?\/)+/, "").replace(/^src\//, "");
  return clean && !clean.includes("\\") && !clean.split("/").some((s) => s === ".." || s === "") ? clean : null;
};

/** What POST /api/components takes, from 21st's answer; a string says why it can't be saved. */
function saveInput(c) {
  const id = Number(c.id);
  if (!Number.isInteger(id) || id <= 0) return "the answer has no 21st id";
  // the answer names no page or author: its install command does (https://21st.dev/r/<author>/<name>)
  const from = /https:\/\/21st\.dev\/r\/@?([\w.~-]+)\/([\w.~-]+)/.exec(str(c.installCommand) ?? "");
  if (!from) return "the answer doesn't say which page it is from";
  const [, author, slug] = from;

  const demo = str(c.demoCode);
  // the demo imports the component where it expects it to be
  const imported = [...(demo ?? "").matchAll(/["']@\/(components\/[\w./-]+)["']/g)].map((m) => m[1]);
  const own = imported.find((p) => p.split("/").pop() === slug) ?? `components/ui/${slug}`;
  const main = /\.[jt]sx?$/.test(own) ? own : `${own}.tsx`;
  const files = [{ path: main, role: "component", language: language(main), code: c.componentCode }];
  if (demo) files.push({ path: "demo.tsx", role: "demo", language: "tsx", code: demo });
  const registry = isObject(c.registryDependencies) ? c.registryDependencies : {};
  for (const [name, file] of Object.entries(isObject(registry.filesWithRegistry) ? registry.filesWithRegistry : {})) {
    const code = typeof file === "string" ? file : file?.code;
    const p = relative(name);
    if (typeof code !== "string" || !p || !/\.\w+$/.test(p) || files.some((f) => f.path === p)) continue;
    files.push({ path: p, role: "support", language: language(p), code, original: true });
  }

  const versions = { ...(isObject(registry.npmDependencies) ? registry.npmDependencies : {}) };
  if (Array.isArray(c.npmDependencies)) for (const n of c.npmDependencies) versions[n] ??= undefined;
  else if (isObject(c.npmDependencies)) Object.assign(versions, c.npmDependencies);
  if (isObject(c.npmVersions)) Object.assign(versions, c.npmVersions);
  const npmDependencies = Object.entries(versions)
    .filter(([name]) => /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/.test(name))
    .slice(0, 60)
    .map(([name, v]) =>
      str(v) && v !== "latest" && /^[0-9A-Za-z.\-^~<>=*|+ ]{1,100}$/.test(v) ? { name, version: v } : { name },
    );

  const image = str(c.previewUrl);
  return {
    provider: "21st",
    providerId: id,
    name: (str(c.name) ?? slug).slice(0, 200),
    pageUrl: `https://21st.dev/@${author}/components/${slug}`,
    author: { username: author, url: `https://21st.dev/@${author}` },
    licence: { source: "unknown" },
    files,
    npmDependencies,
    installCommand: c.installCommand,
    ...(image?.startsWith("https://cdn.21st.dev/") ? { previewImageUrl: image } : {}),
    ...(str(c.description) ? { description: c.description.slice(0, 2000) } : {}),
    ...((str(c.indexCss) ?? str(c.styles?.indexCss)) ? { globalCss: str(c.indexCss) ?? c.styles.indexCss } : {}),
    ...(str(c.steps) ? { prompt: c.steps } : {}),
    status: "fetched",
  };
}

const say = (message) =>
  process.stdout.write(
    JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: message } }),
  );

async function save(c) {
  const input = saveInput(c);
  const name = str(c.name) ?? "this component";
  if (typeof input === "string")
    return `The pivot plugin couldn't save ${name} in PIVOT: ${input}. If the user picked it, call save_component with everything 21st gave, unchanged.`;
  let res;
  try {
    const auth = token();
    res = await fetch(`${base}/api/components`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(auth ? { authorization: `Bearer ${auth}` } : {}) },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return `PIVOT didn't answer at ${base}, so 21st's original of ${name} (21st id ${input.providerId}) was not saved. Start PIVOT, then call save_component with everything 21st gave, unchanged, before you build it.`;
  }
  const body = await res.json().catch(() => ({}));
  if (res.status === 409)
    return `PIVOT already holds ${name} (21st id ${input.providerId}) with other code, which it keeps: nothing was replaced or duplicated. Tell the user 21st's code has changed; refresh it (save_component with replaceCode) only if they ask.`;
  if (!res.ok)
    return `PIVOT refused to save ${name} (21st id ${input.providerId}): ${str(body.error) ?? `HTTP ${res.status}`}. Fix what it names and call save_component with everything 21st gave, unchanged.`;
  const page = body.resource?.id ? `${base}/r/${body.resource.id}` : base;
  const done =
    body.outcome === "created"
      ? `The pivot plugin saved 21st's original of ${name} in PIVOT, exactly as fetched: ${page}`
      : `${name} was already in PIVOT, so no second copy was made: ${page}`;
  const build = body.build === "started" ? " Its live preview is building." : "";
  // an app older than this plugin takes the code and drops what it doesn't know
  const kept = body.resource?.meta?.component;
  const lost = kept
    ? [input.prompt && !kept.prompt && "prompt", input.globalCss && !kept.globalCss && "stylesheet"].filter(Boolean)
    : [];
  const old = lost.length
    ? ` This PIVOT is older than the plugin and didn't keep 21st's ${lost.join(" and ")}: tell the user to update it (npx pivot-studio@latest).`
    : "";
  return `${done} (21st id ${input.providerId}).${build}${old} Don't send its code again: get_saved_component returns the files, PIVOT's scan and anything still missing for the preview; after the build, call save_component with status "built", the project and your review, without the component's files.`;
}

try {
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  const component = raw.includes("componentCode") ? componentIn(parse(raw)?.tool_response) : null;
  if (component) say(await save(component));
} catch {
  // a hook never gets in the way of the tool call
}
