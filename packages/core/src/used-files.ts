/**
 * Which files a project really uses: it starts at the entry and follows every import it can resolve inside the
 * given files. A copy of a design then carries the shared parts it draws with and none of the others.
 */
export interface UsedFiles {
  used: string[];
  unused: string[];
  /** Imports that name a file which isn't there. */
  missing: { from: string; path: string }[];
}

const CODE = /\.(tsx?|jsx?|mjs|cjs)$/;
const STYLE = /\.(css|scss|less)$/;
const TRIES = [
  "",
  ".tsx",
  ".ts",
  ".jsx",
  ".js",
  ".mjs",
  ".css",
  ".json",
  "/index.tsx",
  "/index.ts",
  "/index.jsx",
  "/index.js",
];

const withoutComments = (code: string) =>
  code.replace(
    /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|(^|[^:\\])\/\/[^\n]*/g,
    (_, text, before) => text ?? before ?? "",
  );

/** Every path a file asks for, as it is written there. */
export function importsOf(path: string, text: string): string[] {
  const code = withoutComments(text);
  const found: string[] = [];
  const all = (re: RegExp) => {
    for (const m of code.matchAll(re)) found.push(m[1]);
  };
  if (CODE.test(path)) {
    all(/\b(?:import|export)\s[^"'`;]*?\bfrom\s*["']([^"']+)["']/g);
    all(/\bimport\s*["']([^"']+)["']/g);
    all(/\b(?:import|require)\s*\(\s*["'`]([^"'`$]+)["'`]\s*\)/g);
    all(/\bnew\s+URL\(\s*["']([^"']+)["']\s*,\s*import\.meta\.url/g);
  }
  if (STYLE.test(path)) {
    all(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)/g);
    all(/\burl\(\s*["']?([^"')]+)["']?\s*\)/g);
  }
  return [...new Set(found)];
}

const join = (from: string, to: string) => {
  const parts = from.split("/").slice(0, -1);
  for (const p of to.split("/")) {
    if (p === "..") parts.pop();
    else if (p && p !== ".") parts.push(p);
  }
  return parts.join("/");
};

/** `aliases` maps the start of an import to a folder: `{ "@/": "src/" }`. */
export function usedFiles(
  files: ReadonlyMap<string, string>,
  entries: readonly string[],
  aliases: Record<string, string> = { "@/": "src/" },
): UsedFiles {
  const used = new Set<string>();
  const missing: UsedFiles["missing"] = [];
  const queue = [...entries];
  while (queue.length) {
    const path = queue.pop()!;
    if (used.has(path)) continue;
    const text = files.get(path);
    if (text === undefined) {
      missing.push({ from: "", path });
      continue;
    }
    used.add(path);
    for (const raw of importsOf(path, text)) {
      const to = raw.replace(/[?#].*$/, "");
      const alias = Object.keys(aliases).find((a) => to.startsWith(a));
      const inside = to.startsWith(".") || (STYLE.test(path) && !/^([a-z]+:|\/|#|~)/i.test(to) && !!to);
      if (!alias && !inside) continue; // a package, a data: address, a page elsewhere
      const at = alias ? aliases[alias] + to.slice(alias.length) : join(path, to);
      // TypeScript lets an import say ./x.js for x.ts
      const hit = [at, at.replace(/\.js$/, "")].flatMap((a) => TRIES.map((t) => a + t)).find((p) => files.has(p));
      if (hit) queue.push(hit);
      else missing.push({ from: path, path: raw });
    }
  }
  const sort = (a: string, b: string) => a.localeCompare(b);
  return {
    used: [...used].sort(sort),
    unused: [...files.keys()].filter((f) => !used.has(f)).sort(sort),
    missing,
  };
}
