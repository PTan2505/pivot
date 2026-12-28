// Keyboard focus rings in the web app and the extension. In Tailwind 4 `outline-none` (and `outline-hidden`) sets
// `--tw-outline-style: none`, and `outline-2` draws with that variable, so `outline-none focus-visible:outline-2` shows
// no ring. The same variant needs a style of its own: `focus-visible:outline-solid`. This test covers both apps and
// lives here because it needs TypeScript's parser, which packages/core's TypeScript 7 doesn't have.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const SOURCES = ["apps/web/src", "apps/extension/src"];
const MERGERS = new Set(["cn", "cva", "clsx", "twMerge"]);

/** `focus-visible:!outline-2` → `["focus-visible", "outline-2"]`; colons inside brackets don't split. */
function parts(token: string): [variant: string, utility: string] {
  let depth = 0;
  let cut = -1;
  for (let i = 0; i < token.length; i++) {
    if ("[(".includes(token[i])) depth++;
    else if ("])".includes(token[i])) depth--;
    else if (token[i] === ":" && depth === 0) cut = i;
  }
  return [token.slice(0, Math.max(cut, 0)), token.slice(cut + 1).replace(/^!|!$/g, "")];
}

/** The outline widths in a class list that draw nothing, because an `outline-none` there leaves them without a style. */
export function invisibleOutlines(classes: string): string[] {
  const tokens = classes.split(/\s+/).filter(Boolean);
  const parsed = tokens.map(parts);
  const has = (variant: string, re: RegExp) => parsed.some(([v, u]) => v === variant && re.test(u));
  const none = /^outline-(none|hidden)$/;
  return tokens.filter((_, i) => {
    const [variant, utility] = parsed[i];
    return (
      /^outline(-\d+|-\[(length:)?[\d.]+\w*\])?$/.test(utility) &&
      (has("", none) || has(variant, none)) &&
      !has(variant, /^outline-(solid|dashed|dotted|double)$/)
    );
  });
}

type Declarations = Map<string, ts.Node>;

const parse = (file: string, code: string) => ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);

const isMerger = (n: ts.Node) => ts.isCallExpression(n) && MERGERS.has(n.expression.getText());

/** Constants and functions by name, so a class list kept in one is read where it is used. */
function declarations(source: ts.SourceFile): Declarations {
  const found: Declarations = new Map();
  const visit = (n: ts.Node) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
      // the result of any other call (a hook, a query) isn't a class list
      if (!ts.isCallExpression(n.initializer) || isMerger(n.initializer)) found.set(n.name.text, n.initializer);
    }
    ts.forEachChild(n, visit);
  };
  visit(source);
  return found;
}

/** Every place in a file where classes end up together: a string, a `cn()`/`cva()` call, a `className`. */
function findInvisible(source: ts.SourceFile, shared: Declarations = new Map()): string[] {
  const local = declarations(source);
  const imported = new Set<string>();
  const collectImports = (n: ts.Node) => {
    if (ts.isImportSpecifier(n)) imported.add(n.name.text);
    ts.forEachChild(n, collectImports);
  };
  collectImports(source);

  const text = (n: ts.Node, seen: Set<ts.Node>): string => {
    if (seen.has(n)) return "";
    seen.add(n);
    if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n)) return n.text;
    if (ts.isIdentifier(n)) {
      const target = local.get(n.text) ?? (imported.has(n.text) ? shared.get(n.text) : undefined);
      return target ? text(target, seen) : "";
    }
    const inner: string[] = [];
    ts.forEachChild(n, (c) => void inner.push(text(c, seen)));
    return inner.join(" ");
  };

  const problems = new Set<string>();
  const visit = (n: ts.Node) => {
    const isClassName = ts.isJsxAttribute(n) && /class(Name)?$/i.test(n.name.getText());
    if (isClassName || isMerger(n) || ts.isStringLiteralLike(n) || ts.isTemplateExpression(n)) {
      const bad = invisibleOutlines(text(n, new Set()));
      if (bad.length) {
        const line = source.getLineAndCharacterOfPosition(n.getStart()).line + 1;
        problems.add(`${source.fileName}:${line} ${[...new Set(bad)].join(" ")}`);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(source);
  return [...problems];
}

describe("focus rings (added 2026-12-27)", () => {
  it("knows which class lists draw no outline", () => {
    expect(invisibleOutlines("outline-none focus-visible:outline-2 focus-visible:outline-accent-text")).toEqual([
      "focus-visible:outline-2",
    ]);
    expect(invisibleOutlines("outline-hidden focus-visible:outline-2")).toHaveLength(1);
    expect(invisibleOutlines("!outline-none focus-within:outline-[3px]")).toHaveLength(1);
    expect(invisibleOutlines("outline-none focus-visible:outline-2 aria-invalid:outline-solid")).toHaveLength(1);
    expect(invisibleOutlines("outline-none focus-visible:outline-2 focus-visible:outline-solid")).toEqual([]);
    expect(invisibleOutlines("focus-visible:outline-2 focus-visible:outline-offset-3")).toEqual([]);
    expect(invisibleOutlines("outline-none focus-visible:ring-2")).toEqual([]);
  });

  it("sees the pair when it is split across cn(), a constant or an import", () => {
    const find = (code: string, shared?: string) =>
      findInvisible(parse("a.tsx", code), shared ? declarations(parse("b.ts", shared)) : undefined);
    expect(find(`<a className={cn("outline-none", on && "focus-visible:outline-2")} />`)).not.toEqual([]);
    expect(find(`const f = "focus-visible:outline-2"; <a className={cn("outline-none", f)} />`)).not.toEqual([]);
    expect(find("const f = `focus-visible:outline-2`; <a className={`outline-none ${f}`} />")).not.toEqual([]);
    expect(
      find(`import { F } from "./b"; <a className={cn("outline-none", F.on)} />`, `const F = { on: "outline-2" };`),
    ).not.toEqual([]);
    expect(find(`<><a className="outline-none" /><a className="focus-visible:outline-2" /></>`)).toEqual([]);
  });

  it("are drawn everywhere: no outline width sits beside outline-none without its own style", () => {
    const files = SOURCES.flatMap((dir) =>
      fs
        .readdirSync(path.join(ROOT, dir), { recursive: true, encoding: "utf8" })
        .filter((f) => /\.tsx?$/.test(f))
        .map((f) => path.join(dir, f)),
    );
    expect(files.length).toBeGreaterThan(50);
    const sources = files.map((f) => parse(f, fs.readFileSync(path.join(ROOT, f), "utf8")));
    const shared: Declarations = new Map(sources.flatMap((s) => [...declarations(s)]));
    const problems = sources.flatMap((s) => findInvisible(s, shared));
    expect(problems, "add the same variant's outline-solid, e.g. focus-visible:outline-solid").toEqual([]);
  });
});
