// What the Copy menu of a component or a saved design puts on the clipboard, and what `pivot-studio add` writes
// (SPEC §25). One place for both, with no Node imports: the page builds the text itself, from the data it already has.
import { standaloneOf } from "./standalone";
import type { ComponentMeta, MyDesignMeta } from "./types";

export interface CopyFile {
  path: string;
  role: string;
  language?: string;
  code: string;
}

/** A component or a saved design, as copying sees it. */
export interface CopySource {
  id: string;
  title: string;
  what: "component" | "design";
  kind: string;
  files: CopyFile[];
  /** npm packages, with a version when one is known. */
  packages: { name: string; version?: string }[];
  /** shadcn registry items it needs. */
  registry: string[];
  /** Its non-code files, each with the path it goes to. */
  assets: { path: string; size?: number }[];
  steps: string[];
  usage: string;
  tokens: { name: string; value: string }[];
  /** Who made it and its licence, for a component of somebody else's. */
  credit?: string;
  /** Its author's own integration prompt (21st's), used word for word. */
  prompt?: string;
  /** Its author's own install command, used instead of PIVOT's. */
  installCommand?: string;
  /** Why it shouldn't be built (a rejected review). */
  warning?: string;
  /** It runs with nothing but its own files, so it can be written as a project. */
  standalone?: boolean;
}

/** More code than this isn't pasted into a prompt: the agent is told how to get the files instead. */
export const PROMPT_CODE_MAX = 60_000;

/** A title as a name for the command line: "Vet clinic console (Warm)" → vet-clinic-console-warm. "" when nothing is left. */
export const slugOf = (title: string) =>
  title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");

export function designSource(r: { id: string; title: string }, d: MyDesignMeta): CopySource {
  return {
    id: r.id,
    title: r.title,
    what: "design",
    kind: d.kind,
    files: d.files,
    packages: d.dependencies,
    registry: [],
    assets: d.assets.map((a) => ({ path: a.path, size: a.size })),
    steps: d.install,
    usage: d.usage,
    tokens: d.tokens,
    standalone: d.kind !== "kit" && standaloneOf(d).ok,
  };
}

export function componentSource(r: { id: string; title: string }, c: ComponentMeta): CopySource {
  const licence = c.licence.spdx || c.licence.name;
  const rejected = c.review?.verdict === "rejected" && c.review.codeSha256 === c.codeSha256;
  return {
    id: r.id,
    title: r.title,
    what: "component",
    kind: "component",
    files: c.files,
    packages: c.npmDependencies,
    registry: c.registryDependencies,
    assets: [],
    steps: [],
    usage: "",
    tokens: [],
    credit: `By ${c.author.name || c.author.username}, ${c.pageUrl}${licence ? `, licence ${licence}` : ", no licence stated"}`,
    ...(c.prompt ? { prompt: c.prompt } : {}),
    ...(c.installCommand ? { installCommand: c.installCommand } : {}),
    ...(rejected ? { warning: `PIVOT's review rejected this code, don't build it: ${c.review!.notes}` } : {}),
  };
}

const main = (s: CopySource) => s.files.find((f) => f.role === "component") ?? demoFile(s) ?? s.files[0];

export const mainFile = main;
export const demoFile = (s: CopySource) => s.files.find((f) => f.role === "demo");

/** `npx pivot-studio add <name>`, or the author's own command. A title with no Latin letters goes by its id. */
export const installCommand = (s: CopySource) =>
  s.installCommand ?? `npx pivot-studio@latest add ${slugOf(s.title) || s.id}`;

/** The command that writes it as a project of its own (package.json, page, shared kit). */
export const projectCommand = (r: { id: string; title: string }) =>
  `npx pivot-studio@latest add ${slugOf(r.title) || r.id} --project`;

const fence = (code: string) => {
  const longest = Math.max(2, ...[...code.matchAll(/`{3,}/g)].map((m) => m[0].length));
  return "`".repeat(longest + 1);
};
const block = (f: CopyFile) => {
  const f3 = fence(f.code);
  return `### ${f.path}\n\n${f3}${f.language && f.language !== "text" ? f.language : ""}\n${f.code.replace(/\n$/, "")}\n${f3}`;
};

/** Every code file under its path, as Markdown. */
export const allFiles = (s: CopySource) => s.files.map(block).join("\n\n") + "\n";

const npmLine = (s: CopySource) =>
  s.packages.length
    ? `npm install ${s.packages.map((p) => (p.version ? `${p.name}@${p.version}` : p.name)).join(" ")}`
    : "";

const COLOUR = /^(#[0-9a-f]{3,8}|(rgba?|hsla?|oklch|oklab|lab|lch|color|color-mix|light-dark)\(.*\))$/i;
const LENGTH = /^-?[\d.]+(px|rem|em)$/;

/**
 * The design's tokens as a Tailwind CSS 4 theme that points at them, so `bg-card` or `rounded-panel` follow the
 * design's own CSS. Only what can be told from the value and the name: colours, corner radii, fonts, text sizes.
 */
export function tailwindTheme(tokens: { name: string; value: string }[]): string {
  const lines: string[] = [];
  const seen = new Set<string>();
  for (const { name, value } of tokens) {
    const bare = name.replace(/^--/, "");
    const v = value.trim();
    let key = "";
    if (COLOUR.test(v)) key = `--color-${bare.replace(/^(color|colour|c)-/, "")}`;
    else if (/^(r|radius|rounded|corner)-/.test(bare) && LENGTH.test(v))
      key = `--radius-${bare.replace(/^(r|radius|rounded|corner)-/, "")}`;
    else if (/^font(-(sans|serif|mono|display|body|heading|family))?$/.test(bare) && /[a-z]/i.test(v))
      key = `--font-${bare.replace(/^font-?/, "") || "sans"}`;
    else if (/^(text|fs|font-size)-/.test(bare) && LENGTH.test(v))
      key = `--text-${bare.replace(/^(text|fs|font-size)-/, "")}`;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    // `inline`: a token of the same name would otherwise point at itself
    lines.push(`  ${key}: ${key === name ? v : `var(${name})`};`);
  }
  return lines.length ? `@theme inline {\n${lines.join("\n")}\n}\n` : "";
}

/** How to bring it into any project, whatever it is written in. */
const FIT = [
  "Look at this project first: its framework, how it styles things, where components live, and what it already has.",
  "**React:** keep the files as they are; change only import paths and names that clash.",
  "**Vue, Svelte, Angular, plain HTML or anything else:** keep the CSS as it is. Rewrite only the markup and the state in this project's own way, with the same elements, class names, roles and keyboard behaviour.",
  "**Tailwind:** plain CSS works beside it. Don't turn the CSS into classes unless asked.",
  "Use this project's own component where it already has the same one (a button, a dialog), and its own tokens when the user wants it to match.",
  "Keep every state (hover, focus, loading, empty, error), the motion with its reduced-motion rule, and the layout at phone and tablet widths.",
  "Then run it and compare it with the original at 390, 834 and 1440 px.",
];

/** The prompt for a coding agent: what it is, its set-up, its code (or how to get it) and how to fit it to the project. */
export function agentPrompt(s: CopySource): string {
  const warning = s.warning ? `> **Stop:** ${s.warning}\n\n` : "";
  if (s.prompt) return warning + s.prompt;
  const size = s.files.reduce((n, f) => n + f.code.length, 0);
  const paste = size <= PROMPT_CODE_MAX;
  const out = [
    `# Add "${s.title}" to this project`,
    `A ${s.what === "design" && s.kind !== "component" ? `${s.kind} design` : "component"} to rebuild exactly: same look, same behaviour.${s.credit ? ` ${s.credit}.` : ""}`,
    "## Fit it to the project",
    FIT.map((l, i) => `${i + 1}. ${l}`).join("\n"),
  ];
  const setup = [
    ...(npmLine(s) ? [`Packages, for a JavaScript project: \`${npmLine(s)}\``] : []),
    ...(s.registry.length ? [`shadcn registry items: ${s.registry.join(", ")}`] : []),
    ...s.steps,
  ];
  if (setup.length) out.push("## Set-up", setup.map((l) => `- ${l}`).join("\n"));
  if (s.usage.trim()) out.push("## How it is used", s.usage.trim());
  const theme = tailwindTheme(s.tokens);
  if (theme) out.push("## Its tokens for Tailwind CSS 4, only if this project uses it", "```css\n" + theme + "```");
  const list = (l: string[]) => l.map((x) => `- ${x}`).join("\n");
  if (paste) {
    out.push("## Files", s.files.map(block).join("\n\n"));
    if (s.assets.length)
      out.push(
        "## Files that aren't code",
        `${list(s.assets.map((a) => `\`${a.path}\``))}\n\nThey aren't in this text. Get them with \`${installCommand(s)}\`, on the machine PIVOT runs on.`,
      );
  } else {
    out.push(
      "## Files",
      `Too much code to paste (${Math.round(size / 1000)} KB). Get the exact files, on the machine PIVOT runs on:\n\n- \`${installCommand(s)}\` writes them into a folder of their own and overwrites nothing;${s.what === "design" ? `\n- or, with the PIVOT plugin, \`get_my_design\` with id \`${s.id}\` and \`writeTo\`.` : ""}\n\nThen read them from disk:\n\n${list([...s.files.map((f) => `\`${f.path}\` (${f.role})`), ...s.assets.map((a) => `\`${a.path}\``)])}`,
    );
  }
  return warning + out.join("\n\n") + "\n";
}
