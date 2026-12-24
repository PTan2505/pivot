// A component's CSS variables (SPEC §21, added 2026-11-30). A shadcn registry item (what 21st's install command
// fetches) can carry `cssVars`: the theme values its styles read (`var(--space-8)`, `var(--background)`), which the
// install writes into the project's globals.css. 21st's get_component leaves them out, and without them the preview
// draws with no spacing, colours or fonts. PIVOT keeps them with the component and the preview build puts them on the
// page. Pure: no Node APIs, so the MCP server can use it.

import { z } from "zod";

export const CSS_VAR_SCOPES = ["theme", "light", "dark"] as const;
export type CssVarScope = (typeof CSS_VAR_SCOPES)[number];
export type CssVars = Partial<Record<CssVarScope, Record<string, string>>>;

const MAX_VARS = 400;
const NAME = /^(?:--)?[A-Za-z_][\w-]{0,99}$/;
// a value stays one declaration and loads nothing: no ; { } < > or backslash, no url(), image-set() or @import
const UNSAFE_VALUE = /[;{}<>\\]|\burl\s*\(|image-set\s*\(|@import/i;

const scope = z
  .record(
    z.string().regex(NAME, "isn't a CSS variable name"),
    z
      .string()
      .trim()
      .min(1)
      .max(1000)
      .refine(
        (v) => !UNSAFE_VALUE.test(v),
        "must be a plain CSS value (no ; { } < > \\, url(), image-set() or @import)",
      ),
  )
  .refine((r) => Object.keys(r).length <= MAX_VARS, `holds at most ${MAX_VARS} variables`);

/** `cssVars` as a shadcn registry item gives it: `theme` and `light` go on :root, `dark` on .dark. */
export const cssVarsInput = z.object({ theme: scope.optional(), light: scope.optional(), dark: scope.optional() });

const prefixed = (name: string) => (name.startsWith("--") ? name : `--${name}`);

/** The variables with their names as CSS writes them (shadcn sometimes leaves out the leading --), or undefined when there are none. */
export function normalizeCssVars(v: CssVars | undefined): CssVars | undefined {
  if (!v) return undefined;
  const out: CssVars = {};
  for (const s of CSS_VAR_SCOPES) {
    const entries = Object.entries(v[s] ?? {});
    if (entries.length) out[s] = Object.fromEntries(entries.map(([k, val]) => [prefixed(k), val.trim()]));
  }
  return Object.keys(out).length ? out : undefined;
}

/** The stylesheet the install would add to globals.css: theme and light values on :root, dark ones on .dark. */
export function cssVarsStylesheet(v: CssVars): string {
  const block = (sel: string, vars: Record<string, string>) => {
    const lines = Object.entries(vars).map(([k, val]) => `  ${prefixed(k)}: ${val};`);
    return lines.length ? `${sel} {\n${lines.join("\n")}\n}\n` : "";
  };
  return block(":root", { ...v.theme, ...v.light }) + block(".dark", v.dark ?? {});
}

/**
 * The variables a component's global stylesheet (21st's `indexCss`) sets in plain `:root`, `.dark` and `@theme` blocks,
 * as `cssVars` (added 2026-12-24). `@theme inline` is left out: its values name other variables for Tailwind, and one
 * that names itself would be empty on the page.
 */
export function cssVarsOf(css: string): CssVars | undefined {
  const out: CssVars = {};
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(:root|\.dark|@theme)\s*\{([^{}]*)\}/g)) {
    const vars = (out[m[1] === ".dark" ? "dark" : m[1] === ":root" ? "light" : "theme"] ??= {});
    for (const d of m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) {
      const value = d[2].trim();
      if (Object.keys(vars).length < MAX_VARS && NAME.test(d[1]) && value.length <= 1000 && !UNSAFE_VALUE.test(value))
        vars[d[1]] = value;
    }
  }
  return normalizeCssVars(out);
}

/** A global stylesheet without what loads something else: imports, plugins, configs and source globs. */
export const withoutImports = (css: string) =>
  css.replace(/@(?:import|plugin|config|source|reference|charset)\b(?:"[^"]*"|'[^']*'|\([^)]*\)|[^;"'(])*;/g, "");

const SCRIPT = /\.(tsx|ts|jsx|js|mjs)$/;
export const CSS_VARS_DIR = "__pivot__";
/** Where a component's global stylesheet goes in a build: compiled with the page's Tailwind theme (build-page.ts). */
export const GLOBAL_CSS_PATH = `${CSS_VARS_DIR}/globals.css`;

/**
 * The files a preview build bundles when the component has CSS variables: its own files, led by a stylesheet holding
 * them and an entry that imports it and re-exports the file the page would render (its demo, or else the component).
 * The entry takes that file's role and goes first, so the build renders it in its place. Without variables, the
 * files as they are. (added 2026-12-24) A global stylesheet goes along at GLOBAL_CSS_PATH, for the page's Tailwind; a
 * cloud builder set up before that ignores it and still has the variables.
 */
export function withCssVars<F extends { path: string; role: string; code: string }>(
  files: F[],
  cssVars: CssVars | undefined,
  globalCss?: string,
): (F | { path: string; role: string; language: string; code: string })[] {
  const vars = normalizeCssVars(cssVars);
  if (globalCss) {
    const sheet = { path: GLOBAL_CSS_PATH, role: "support", language: "css", code: globalCss };
    return [...withCssVars(files, cssVars), sheet];
  }
  const target =
    files.find((f) => f.role === "demo" && SCRIPT.test(f.path)) ??
    files.find((f) => f.role === "component" && SCRIPT.test(f.path));
  if (!vars || !target) return files;
  const spec = JSON.stringify(`../${target.path.replace(SCRIPT, "")}`);
  const entry = [
    `import "./theme.css";`,
    `import * as M from ${spec};`,
    `const Pick = M.default ?? Object.values(M).find((v) => typeof v === "function");`,
    `export default Pick;`,
    "",
  ].join("\n");
  return [
    { path: `${CSS_VARS_DIR}/entry.tsx`, role: target.role, language: "tsx", code: entry },
    { path: `${CSS_VARS_DIR}/theme.css`, role: "support", language: "css", code: cssVarsStylesheet(vars) },
    ...files,
  ];
}

const VAR_USE = /var\(\s*(--[\w-]+)/g;
// a definition in CSS (`--x: …`) or in a style object (`"--x": …`, `['--x']: …`)
const VAR_DEF = /(?:^|[\s{;,(["'])(--[\w-]+)["'\]]?\s*:/g;

/**
 * The CSS variables the files read with var() that no saved file defines and `cssVars` doesn't hold, in first-seen
 * order: a sign the registry item's cssVars weren't saved.
 */
export function undefinedCssVars(files: { path: string; code: string }[], cssVars?: CssVars): string[] {
  const defined = new Set<string>();
  for (const f of files) for (const m of f.code.matchAll(VAR_DEF)) defined.add(m[1]);
  const vars = normalizeCssVars(cssVars);
  for (const s of CSS_VAR_SCOPES) for (const k of Object.keys(vars?.[s] ?? {})) defined.add(k);
  const out = new Set<string>();
  for (const f of files) for (const m of f.code.matchAll(VAR_USE)) if (!defined.has(m[1])) out.add(m[1]);
  return [...out];
}
