// What an item of the public library says about itself (docs/hosted-library-requirements.md §4 and §5): the fixed
// lists of the filters, the fields proposed from a saved design, and the first draft of its prompt. No Node imports,
// and no database: the owner's pages will show the same lists.
import type { MyDesignKind, MyDesignMeta } from "./types";

/** Input the library can't take, or a draft that isn't ready for it. The API answers 400. */
export class LibraryError extends Error {}

export const LIBRARY_KINDS = ["Project", "Component", "Kit"] as const;
export const LIBRARY_TYPES = ["Dashboard", "Landing page", "Shop", "Portfolio", "Docs", "Sign-in", "Settings"] as const;
export const LIBRARY_COLOURS = [
  "Black",
  "Grey",
  "Red",
  "Orange",
  "Yellow",
  "Green",
  "Teal",
  "Blue",
  "Purple",
  "Pink",
] as const;
export const LIBRARY_STYLES = [
  "Minimal",
  "Glass",
  "3D",
  "Editorial",
  "Playful",
  "Bento",
  "Retro",
  "Brutalist",
] as const;

export type LibraryKind = (typeof LIBRARY_KINDS)[number];
export type LibraryType = (typeof LIBRARY_TYPES)[number];
export type LibraryColour = (typeof LIBRARY_COLOURS)[number];
export type LibraryStyle = (typeof LIBRARY_STYLES)[number];

export interface LibraryFields {
  name: string;
  /** One line, at most DESCRIPTION_MAX characters. */
  description: string;
  kind: LibraryKind;
  type: LibraryType | null;
  colour: LibraryColour | null;
  /** One or two. */
  styles: LibraryStyle[];
}

export const DESCRIPTION_MAX = 160;

/** Sent with every preview. The site sends the same one. */
export const PREVIEW_POLICY = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "media-src data: blob:",
  // a model or sound inlined as a data URL is read with fetch
  "connect-src data: blob:",
  "form-action 'none'",
  "base-uri 'none'",
].join("; ");

// ---- what a draft records ----------------------------------------------------------------------------------------------

export const LIBRARY_STEPS = [
  "freeze",
  "assemble",
  "lock",
  "install",
  "build",
  "bundle",
  "try",
  "check",
  "picture",
  "describe",
  "licences",
  "seal",
] as const;
export type LibraryStep = (typeof LIBRARY_STEPS)[number];

export interface LibraryReport {
  /** Each finished step, with what it found in a few words. */
  steps: { step: LibraryStep; note: string; ms: number }[];
  /** Why it can't be published. The first step that finds one stops the draft. */
  refused: string[];
  /** What the owner decides on. */
  warnings: string[];
  /** What it waits for, that isn't wrong with it: its kit, the licence's text. */
  waiting: string[];
  /** Areas opened in the closed frame, by width. */
  areas?: { desktop: string[]; phone: string[] };
  /** The mockup check's findings, counted. */
  check?: { errors: number; warnings: number; open: string[] };
  /** The kit it is built with. */
  kit?: { id: string; name: string };
  /** For the item's page: its main colours, and what it is made with. */
  swatches?: string[];
  madeWith?: string[];
  /** References its design session used, for the owner to compare with. */
  references?: { id: string | null; title: string; url: string | null }[];
  /** The card as PIVOT proposed it. What differs from it later is the owner's, and is kept when it is prepared again. */
  proposed?: LibraryFields;
}

export interface LibraryManifest {
  /** The project's files, as in the zip. */
  files: { path: string; sha256: string; bytes: number }[];
  /** The draft's own files, in the blob store under `library/<draft id>/`. */
  parts: { name: LibraryPart; type: string; sha256: string; bytes: number }[];
  /** sha256 over the files, the parts, the fields and the prompt: what was tried is what is sent. */
  seal: string;
}

/** What the seal is taken over: the files, the draft's own files, the card and the prompt. The site checks the same. */
export function sealText(
  m: Omit<LibraryManifest, "seal">,
  f: Pick<LibraryFields, "name" | "description" | "kind" | "type" | "colour" | "styles">,
  prompt: string,
): string {
  const files = m.files.map((x) => ({ path: x.path, sha256: x.sha256, bytes: x.bytes }));
  const parts = m.parts.map((x) => ({ name: x.name, type: x.type, sha256: x.sha256, bytes: x.bytes }));
  return JSON.stringify([files, parts, [f.name, f.description, f.kind, f.type, f.colour, f.styles], prompt]);
}

export const LIBRARY_PARTS = {
  "files.zip": "application/zip",
  "preview.html": "text/html; charset=utf-8",
  "card.webp": "image/webp",
  "desktop.webp": "image/webp",
  "tablet.webp": "image/webp",
  "phone.webp": "image/webp",
  // a component only: its code, for "Copy code"
  "code.txt": "text/plain; charset=utf-8",
} as const;
export type LibraryPart = keyof typeof LIBRARY_PARTS;

const kindOf = (kind: MyDesignKind): LibraryKind =>
  kind === "kit" ? "Kit" : kind === "page" ? "Project" : "Component";

/** The library's page types this workspace's own names stand for. */
const TYPE_WORDS: [RegExp, LibraryType][] = [
  [/dashboard|console|admin/i, "Dashboard"],
  [/landing|marketing|home/i, "Landing page"],
  [/shop|store|product|checkout|cart|commerce/i, "Shop"],
  [/portfolio/i, "Portfolio"],
  [/docs|documentation/i, "Docs"],
  [/auth|sign|login|log in/i, "Sign-in"],
  [/settings/i, "Settings"],
];

// ---- the primary colour --------------------------------------------------------------------------------------------

type Rgb = [number, number, number];

function parseColour(value: string): Rgb | null {
  const hex = value.match(/^#([0-9a-f]{3,8})\b/i)?.[1];
  if (hex && [3, 4, 6, 8].includes(hex.length)) {
    const full = hex.length < 6 ? [...hex].map((c) => c + c).join("") : hex;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb;
  }
  const rgb = value.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  return rgb ? (rgb.slice(1, 4).map(Number) as Rgb) : null;
}

/** The library's name for a colour, or null when the value can't be read. */
export function colourName(value: string): LibraryColour | null {
  const rgb = parseColour(value.trim());
  if (!rgb) return null;
  const [r, g, b] = rgb.map((n) => n / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const light = (max + min) / 2;
  const chroma = max - min;
  if (light < 0.11) return "Black";
  if (chroma < 0.1) return light < 0.3 ? "Black" : "Grey";
  const hue = 60 * (max === r ? ((g - b) / chroma + 6) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4);
  if (hue < 14 || hue >= 345) return "Red";
  if (hue < 45) return "Orange";
  if (hue < 70) return "Yellow";
  if (hue < 158) return "Green";
  if (hue < 192) return "Teal";
  if (hue < 250) return "Blue";
  if (hue < 295) return "Purple";
  return "Pink";
}

const ACCENTS = [/^--(color-)?accent$/, /^--(color-)?brand$/, /^--(color-)?primary$/, /^--(color-)?solid$/];

/** Its accent token, followed through `var()` to a value. */
export function accentOf(tokens: { name: string; value: string }[]): string | null {
  const value = new Map(tokens.map((t) => [t.name, t.value]));
  for (const re of ACCENTS) {
    let v = tokens.find((t) => re.test(t.name))?.value;
    for (let i = 0; v && i < 5; i++) {
      const ref: string | undefined = v.match(/^var\(\s*(--[\w-]+)/)?.[1];
      if (!ref) break;
      v = value.get(ref);
    }
    if (v && parseColour(v.trim())) return v.trim();
  }
  return null;
}

/** A kit has no colours of its own: its demo page's stylesheet says which one it is shown in. The first value counts. */
function demoTokens(files: { path: string; role: string; code: string }[]) {
  const demo = files.find((f) => f.role === "demo")?.path;
  const folder = demo?.slice(0, demo.lastIndexOf("/") + 1);
  const css = files.filter((f) => folder && f.path.startsWith(folder) && f.path.endsWith(".css"));
  const seen = new Map<string, string>();
  for (const f of css)
    for (const [, name, value] of f.code.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g))
      if (!seen.has(name)) seen.set(name, value.trim());
  return [...seen].map(([name, value]) => ({ name, value }));
}

// ---- the proposal ----------------------------------------------------------------------------------------------------

/** The first sentence of the usage notes as one line, cut at a word when it is long. */
export function firstLine(usage: string): string {
  const text = usage
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .find((p) => p && !/^[#>`|-]/.test(p));
  if (!text) return "";
  const plain = text
    .replace(/\s+/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\*\*/g, "");
  const sentence = plain.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? plain;
  if (sentence.length <= DESCRIPTION_MAX) return sentence;
  // a long sentence usually says what it is before a colon, then lists its parts
  const head = sentence.split(/:\s/)[0];
  if (head.length >= 20 && head.length < DESCRIPTION_MAX) return `${head}.`;
  return `${sentence
    .slice(0, DESCRIPTION_MAX - 1)
    .replace(/\s+\S*$/, "")
    .replace(/[,;:]$/, "")}…`;
}

export function proposeFields(d: {
  title: string;
  description: string;
  tags: { kind: string; name: string }[];
  design: Pick<MyDesignMeta, "kind" | "usage" | "tokens"> & { files?: { path: string; role: string; code: string }[] };
}): LibraryFields {
  const named = (kind: string) => d.tags.filter((t) => t.kind === kind).map((t) => t.name);
  const accent = accentOf(d.design.tokens) ?? accentOf(demoTokens(d.design.files ?? []));
  return {
    name: d.title.trim(),
    description: d.description.trim().replace(/\s+/g, " ").slice(0, DESCRIPTION_MAX) || firstLine(d.design.usage),
    kind: kindOf(d.design.kind),
    type:
      named("pageType")
        .map((n) => TYPE_WORDS.find(([re]) => re.test(n))?.[1])
        .find(Boolean) ?? null,
    colour: accent ? colourName(accent) : null,
    styles: LIBRARY_STYLES.filter((s) => named("visualStyle").some((n) => n.toLowerCase() === s.toLowerCase())).slice(
      0,
      2,
    ),
  };
}

/** What the owner still has to fill in before the item can be published. */
export function fieldGaps(f: LibraryFields, prompt: string, usage: string): string[] {
  return [
    ...(f.name.trim() ? [] : ["a name"]),
    ...(f.description.trim() ? [] : ["a one-line description"]),
    ...(f.type ? [] : ["its type"]),
    ...(f.colour ? [] : ["its primary colour"]),
    ...(f.styles.length ? [] : ["its style"]),
    ...(prompt.trim() ? [] : ["the prompt"]),
    ...(usage.trim() ? [] : ["usage notes"]),
  ];
}

const hexOf = (rgb: Rgb) => `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`;
const apart = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Up to four colours that stand for a design: its accent, its darkest, its lightest, then what is furthest from those. */
export function swatchesOf(tokens: { name: string; value: string }[]): string[] {
  const accent = accentOf(tokens);
  const all = tokens.map((t) => parseColour(t.value.trim())).filter((c): c is Rgb => !!c);
  if (!all.length) return [];
  const light = ([r, g, b]: Rgb) => r * 0.3 + g * 0.59 + b * 0.11;
  const sorted = [...all].sort((a, b) => light(a) - light(b));
  const out: Rgb[] = [];
  const add = (c: Rgb | null) => {
    if (c && out.every((o) => apart(o, c) > 28)) out.push(c);
  };
  add(accent ? parseColour(accent) : null);
  add(sorted[0]);
  add(sorted.at(-1)!);
  while (out.length < 4) {
    const next = all.map((c) => ({ c, d: Math.min(...out.map((o) => apart(o, c))) })).sort((a, b) => b.d - a.d)[0];
    if (!next || next.d <= 28) break;
    out.push(next.c);
  }
  return out.map(hexOf);
}

/** What it is made with, in the words an item's page uses. */
export function madeWithOf(files: { path: string }[], packages: Record<string, string>): string[] {
  const has = (re: RegExp) => files.some((f) => re.test(f.path));
  const major = (v: string) => v.match(/\d+/)?.[0] ?? "";
  const names: [string, string][] = [
    ["react", "React"],
    ["three", "three.js"],
    ["gsap", "GSAP"],
    ["motion", "Motion"],
    ["tailwindcss", "Tailwind CSS"],
  ];
  return [
    ...names.filter(([p]) => packages[p]).map(([p, n]) => (p === "three" ? n : `${n} ${major(packages[p])}`.trim())),
    ...(has(/\.tsx?$/) ? ["TypeScript"] : []),
    ...(!packages.tailwindcss && has(/\.css$/) ? ["plain CSS"] : []),
  ];
}

/** The areas a preview's menu names, without counts beside them and without the person who is signed in. */
export const areaNames = (areas: string[]) => [
  ...new Set(areas.map((a) => a.replace(/\s+\d[\d,.]*\+?$/, "").trim()).filter((a) => a && !a.includes(", "))),
];

// ---- the prompt ------------------------------------------------------------------------------------------------------

/** Filled in by the site for one user and one copy (I3), never before. */
export const PROMPT_LINK = "{{FILES_LINK}}";
export const PROMPT_SHA = "{{FILES_SHA256}}";
export const COMPARE_WIDTHS = [390, 834, 1440] as const;

type Code = { path: string; role: string; code: string };
const code = (s: string) => `\`${s}\``;
const some = (all: string[], n: number) =>
  all.length > n ? `${all.slice(0, n).join(", ")} and ${all.length - n} more` : all.join(", ");

/** The components a file offers: its exported names that start with a capital. */
const exported = (f: Code) => [
  ...new Set(
    [...f.code.matchAll(/\bexport\s+(?:default\s+)?(?:async\s+)?(?:function|const|class)\s+([A-Z]\w*)/g)]
      .map((m) => m[1])
      .filter((n) => /[a-z]/.test(n)),
  ),
];

export const markFile = (files: { path: string }[]) =>
  files.find((f) => /(^|\/)[\w-]*(logo|mark|brand)[\w-]*\.(tsx|jsx|ts|js|svg|png)$/i.test(f.path))?.path ?? null;

/**
 * The first draft of an item's prompt (§5): the same design, the user's features. It names the design's own files,
 * tokens and parts; the owner reads and finishes it before publishing.
 */
export function libraryPrompt(
  f: Pick<LibraryFields, "name" | "kind" | "description">,
  d: Pick<MyDesignMeta, "files" | "tokens" | "usage"> & { assets: { path: string }[] },
): string {
  const files = d.files as Code[];
  const css = files.filter((x) => /\.css$/i.test(x.path));
  const styles = css.map((x) => x.code).join("\n");
  const names = (re: RegExp) => d.tokens.filter((t) => re.test(t.name)).map((t) => code(t.name));
  const type = names(/font|text|size|weight|leading|tracking/i);
  const space = names(/-(space|gap|pad\w*|radius|rounded|r)(-|$)/i);
  const move = names(/ease|dur|speed|motion|spring/i);
  const other = new Set([...type, ...space, ...move]);
  const colours = d.tokens.map((t) => code(t.name)).filter((n) => !other.has(n));
  const fonts = [
    ...new Set([...styles.matchAll(/@font-face\s*\{[^}]*?font-family:\s*["']?([^"';}]+)/g)].map((m) => m[1].trim())),
  ];
  const frames = [...new Set([...styles.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => code(m[1])))];
  const breaks = [...new Set([...styles.matchAll(/@media[^{]*?width\s*(?::|[<>]=?)\s*([\d.]+px)/g)].map((m) => m[1]))]
    .sort((a, b) => parseFloat(a) - parseFloat(b))
    // 900px and 901px are the two sides of one step
    .filter((w, i, all) => !i || parseFloat(w) - parseFloat(all[i - 1]) > 1);
  const theme = css
    .map((x) => ({ path: x.path, n: x.code.match(/^\s*--[\w-]+\s*:/gm)?.length ?? 0 }))
    .sort((a, b) => b.n - a.n)[0];
  const parts = files
    .filter((x) => /\.[jt]sx$/.test(x.path) && x.role !== "demo" && !/(^|\/)pages?\//.test(x.path))
    .map((x) => ({ path: x.path, names: exported(x) }))
    .filter((x) => x.names.length);
  const pages = files.filter((x) => /(^|\/)pages?\/[^/]+\.[jt]sx$/.test(x.path)).map((x) => code(x.path));
  const data = files.find((x) => /(^|\/)data\.[jt]sx?$/.test(x.path))?.path;
  const mark = markFile([...files, ...d.assets]);
  const what = f.kind === "Kit" ? "kit" : f.kind === "Component" ? "component" : "app";
  const list = (l: (string | false | undefined)[]) =>
    l
      .filter(Boolean)
      .map((x) => `- ${x}`)
      .join("\n");

  return `# Build my ${what} with the design of "${f.name}"

## 1. What I want built

<!-- Write your features here: who uses it, what they do in it, which screens. -->

If the lines above are empty, ask me what I want to build before you do anything else.

## 2. Get the files

"${f.name}": ${f.description}

Start from its real files, never from a picture or a description of it.

- Download: ${PROMPT_LINK} (a zip; the link is mine alone and works for one hour)
- Its sha256: ${PROMPT_SHA}. Check it before you unpack; if it differs, stop and tell me.
- Unpack it into a new, empty folder, read \`README.md\`, then run \`npm ci\` and \`npm run dev\`. If my project already exists, bring the files in from there.

## 3. Keep exactly

${list([
  colours.length > 0 &&
    `The colours: ${some(colours, 14)}.${theme?.n ? ` All are in ${code(theme.path)}.` : ""} Use the names, never a new value beside them.`,
  (fonts.length > 0 || type.length > 0) &&
    `The type: ${[...fonts, ...type.slice(0, 8)].join(", ")}, with the sizes and weights it has now.`,
  `The spacing, corners and layout${space.length ? ` (${some(space, 8)})` : ""}.`,
  parts.length > 0 &&
    "These components, with every state they have (hover, focus, open, empty, disabled). Rename one when its name is about the sample; how it looks and works stays:",
])}
${parts.map((p) => `  - ${code(p.path)}: ${some(p.names, 12)}`).join("\n")}
${list([
  `The motion${frames.length || move.length ? ` (${some([...move, ...frames], 10)})` : ""}, and its version for people who ask for less motion.`,
  `How it changes on a tablet and a phone${breaks.length ? ` (at ${breaks.slice(0, 6).join(", ")})` : ""}.`,
])}

## 4. Change freely

${list([
  "The features, words and numbers, and every name of a person, company or product. They are all samples: none of them stays.",
  data && `The data: ${code(data)} holds the sample records.`,
  pages.length > 0 && `Which pages there are. Today: ${some(pages, 14)}.`,
  mark ? `The mark, in ${code(mark)}: put mine there, or a plain one if I have none.` : "The name and mark: use mine.",
])}

## 5. A screen or part it doesn't have

Build it from the components and tokens above, so it looks as if it had always been there. When something is missing, make it to match, once, beside the others, and tell me what you added.

## 6. Another stack

If my project doesn't use React, keep the CSS as it is and rewrite only the markup and the state.

## 7. Check before you say it is done

Keep an untouched copy of the files beside your work and run both. Compare them at ${COMPARE_WIDTHS.slice(0, -1).join(", ")} and ${COMPARE_WIDTHS.at(-1)} px wide. Fix what differs, then list what differs on purpose.

## 8. Licence

Free to use and change in my own work and my clients', and never to be sold or passed on as a design, template or kit: \`LICENSE.md\` in the files has the full text.
`.replace(/\n{3,}/g, "\n\n");
}
