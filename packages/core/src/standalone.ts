// Can a saved design run by itself, and as what project (SPEC §25)? No Node imports: the design's page shows the
// answer, `pivot-studio add --project` and Download zip write the project, and save_my_design tells the agent.
import { importedPackages } from "./imports";
import { myDesignPreviewPlan } from "./preview-plan";
import type { MyDesignMeta } from "./types";

type File = { path: string; role: string; code: string };
type Design = Pick<MyDesignMeta, "files" | "dependencies"> & { assets: { path: string }[] };

export interface Standalone {
  ok: boolean;
  /** Files the code asks for that aren't saved, each with the file that asks. */
  missing: { spec: string; from: string }[];
  /** npm packages the code imports that its dependency list doesn't name. */
  packages: string[];
  /** Why it can't run by itself, besides those. */
  reason?: string;
}

const SCRIPT = /\.[cm]?[jt]sx?$/;
const TESTS = /\.(test|spec|stories)\.[cm]?[jt]sx?$/;
const JS_IMPORT =
  /\bimport\s+(type\s+)?(?:[\w*${}\s,]+?\s+from\s+)?["']([^"'\n]+)["']|\bexport\s+(type\s+)?(?:\*(?:\s+as\s+\w+)?|\{[^}]*\})\s+from\s+["']([^"'\n]+)["']|\bimport\s*\(\s*["']([^"'\n]+)["']\s*\)|\brequire\s*\(\s*["']([^"'\n]+)["']\s*\)/g;
const CSS_IMPORT = /@import\s+(?:url\(\s*)?["']?([^"')\s;]+)/g;
const CSS_URL = /url\(\s*["']?([^"')]+?)["']?\s*\)/g;
const EXT = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", "/index.ts", "/index.tsx", "/index.js"];

function join(dir: string, rel: string) {
  const out: string[] = [];
  for (const part of `${dir}/${rel}`.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}
const dirOf = (p: string) => p.split("/").slice(0, -1).join("/");
const noComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

/** `@/x` means src/x in a project that keeps its code in src, else x. */
export const aliasRoot = (files: { path: string }[]) => (files.some((f) => f.path.startsWith("src/")) ? "src" : "");

export function standaloneOf(d: Design): Standalone {
  const files = d.files as File[];
  const have = new Set([...files.map((f) => join("", f.path)), ...d.assets.map((a) => join("", a.path))]);
  const root = aliasRoot(files);
  const missing: Standalone["missing"] = [];
  const seen = new Set<string>();
  const need = (spec: string, from: string, target: string, exts = EXT) => {
    // TypeScript lets an import say ./x.js for x.ts
    const as = [target, target.replace(/\.js$/, "")];
    if (seen.has(spec) || as.some((t) => exts.some((e) => have.has(t + e)))) return;
    seen.add(spec);
    missing.push({ spec, from });
  };
  const run = files.filter((f) => !TESTS.test(f.path));
  for (const f of run) {
    const dir = dirOf(f.path);
    if (SCRIPT.test(f.path)) {
      for (const m of f.code.matchAll(JS_IMPORT)) {
        if (m[1] || m[3]) continue;
        const spec = (m[2] ?? m[4] ?? m[5] ?? m[6]).replace(/[?#].*$/, "");
        if (spec.startsWith("@/")) need(spec, f.path, join(root, spec.slice(2)));
        else if (/^\.{1,2}(\/|$)/.test(spec)) need(spec, f.path, join(dir, spec));
      }
    } else if (/\.css$/i.test(f.path)) {
      const css = noComments(f.code);
      for (const re of [CSS_IMPORT, CSS_URL])
        for (const m of css.matchAll(re)) {
          const spec = m[1].replace(/[?#].*$/, "");
          if (/^\.{1,2}\//.test(spec)) need(spec, f.path, join(dir, spec), ["", ".css"]);
          else if (/^\/[^/]/.test(spec)) need(spec, f.path, join("public", spec), [""]);
        }
    }
  }
  const named = new Set(["react", "react-dom", ...d.dependencies.map((x) => x.name)]);
  const imported = importedPackages(run);
  const packages = imported.filter((n) => !named.has(n));
  const plan = myDesignPreviewPlan(d);
  const reason = imported.includes("next")
    ? "It is written for a Next.js project."
    : plan.kind === "none"
      ? "It has no React component or HTML page to open."
      : plan.kind === "react" && !files.some((f) => f.role === "demo" && SCRIPT.test(f.path))
        ? "It has no demo page that shows it."
        : undefined;
  return { ok: !missing.length && !packages.length && !reason, missing, packages, ...(reason ? { reason } : {}) };
}

/** Why it needs its source project, in one line ("" when it doesn't). */
export function standaloneLine(s: Standalone): string {
  const list = (all: string[]) => `${all.slice(0, 8).join(", ")}${all.length > 8 ? ` and ${all.length - 8} more` : ""}`;
  return [
    s.reason ?? "",
    s.missing.length
      ? `${s.missing.length === 1 ? "1 file isn't" : `${s.missing.length} files aren't`} saved: ${list(s.missing.map((m) => `${m.spec} (asked for by ${m.from})`))}.`
      : "",
    s.packages.length ? `Packages it imports but doesn't list: ${list(s.packages)}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

// ---- the project around it --------------------------------------------------------------------------------------

const VITE = "^8.4.5";
const PLUGIN_REACT = "^6.4.0";
const TYPESCRIPT = "^5.9.3";
const REACT = "^19.3.1";

/** What the demo file exports, as an import clause and the name it gives the component. */
function demoImport(code: string): string | null {
  if (/\bexport\s+default\b|\bas\s+default\b/.test(code)) return "Demo";
  const named = code.match(/\bexport\s+(?:async\s+)?(?:function|const|class)\s+([A-Z]\w*)/);
  return named ? `{ ${named[1]} as Demo }` : null;
}

/**
 * The files that turn a design into a project of its own: package.json, the page, Vite's settings. Null when it can't
 * run by itself. A path the design already uses keeps the design's file.
 */
export function projectFiles(
  title: string,
  name: string,
  d: Design & Pick<MyDesignMeta, "install" | "usage">,
): { path: string; code: string }[] | null {
  if (!standaloneOf(d).ok) return null;
  const files = d.files as File[];
  const plan = myDesignPreviewPlan(d);
  const dep = (n: string) => d.dependencies.find((x) => x.name === n)?.version;
  const deps: Record<string, string> = Object.fromEntries(d.dependencies.map((x) => [x.name, x.version]));
  const dev: Record<string, string> = { vite: VITE };
  const out: { path: string; code: string }[] = [];
  let page = "index.html";
  const ts = files.some((f) => /\.tsx?$/.test(f.path));
  const tailwind = dep("tailwindcss");
  const tailwindVite = !!tailwind && !files.some((f) => /postcss\.config\./.test(f.path));
  if (tailwindVite) dev["@tailwindcss/vite"] = dep("@tailwindcss/vite") ?? tailwind!;

  if (plan.kind === "react") {
    const demo = files.find((f) => f.role === "demo" && SCRIPT.test(f.path))!;
    const clause = demoImport(demo.code);
    if (!clause) return null;
    deps.react ??= dep("react-dom") ?? REACT;
    deps["react-dom"] ??= deps.react;
    dev["@vitejs/plugin-react"] = PLUGIN_REACT;
    const scripts = files.filter((f) => SCRIPT.test(f.path) || /\.css$/i.test(f.path));
    // a stylesheet no file asks for still belongs to the page
    const loose = files.filter(
      (f) =>
        f.role === "style" &&
        /\.css$/i.test(f.path) &&
        !scripts.some((s) => s !== f && s.code.includes(f.path.split("/").pop()!)),
    );
    const main = `main.${ts ? "tsx" : "jsx"}`;
    out.push(
      {
        path: "index.html",
        code: `<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1" />\n    <title>${title.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</title>\n  </head>\n  <body>\n    <div id="root"></div>\n    <script type="module" src="/${main}"></script>\n  </body>\n</html>\n`,
      },
      {
        path: main,
        code: `import { createRoot } from "react-dom/client";\n${loose.map((f) => `import "./${f.path}";\n`).join("")}import ${clause} from "./${demo.path.replace(/\.[jt]sx?$/, "")}";\n\ncreateRoot(document.getElementById("root")${ts ? "!" : ""}).render(<Demo />);\n`,
      },
    );
    if (ts) {
      dev.typescript = dep("typescript") ?? TYPESCRIPT;
      const major = deps.react.match(/\d+/)?.[0] ?? "19";
      dev["@types/react"] = dep("@types/react") ?? `^${major}`;
      dev["@types/react-dom"] = dep("@types/react-dom") ?? `^${major}`;
      out.push({
        path: "tsconfig.json",
        code:
          JSON.stringify(
            {
              compilerOptions: {
                target: "ES2022",
                module: "ESNext",
                moduleResolution: "Bundler",
                jsx: "react-jsx",
                strict: true,
                noEmit: true,
                skipLibCheck: true,
                types: ["vite/client"],
                paths: { "@/*": [`./${aliasRoot(files) ? "src/" : ""}*`] },
              },
              exclude: ["node_modules", "dist"],
            },
            null,
            2,
          ) + "\n",
      });
    }
  } else if (plan.kind === "html") page = plan.file;

  const react = plan.kind === "react";
  const plugins = [...(react ? ["react()"] : []), ...(tailwindVite ? ["tailwindcss()"] : [])];
  out.push({
    path: "vite.config.js",
    code: `import { fileURLToPath } from "node:url";\n${react ? 'import react from "@vitejs/plugin-react";\n' : ""}${tailwindVite ? 'import tailwindcss from "@tailwindcss/vite";\n' : ""}import { defineConfig } from "vite";\n\nexport default defineConfig({\n  plugins: [${plugins.join(", ")}],\n  resolve: { alias: { "@": fileURLToPath(new URL("./${aliasRoot(files)}", import.meta.url)) } },\n${page === "index.html" ? "" : `  server: { open: "/${page}" },\n  build: { rollupOptions: { input: "${page}" } },\n`}});\n`,
  });
  for (const n of Object.keys(dev)) delete deps[n];
  const sorted = (o: Record<string, string>) =>
    Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
  out.push(
    {
      path: "package.json",
      code:
        JSON.stringify(
          {
            name: name || "design",
            private: true,
            version: "1.0.0",
            type: "module",
            scripts: {
              dev: "vite",
              build: "vite build",
              preview: "vite preview",
              ...(react && ts ? { typecheck: "tsc" } : {}),
            },
            ...(Object.keys(deps).length ? { dependencies: sorted(deps) } : {}),
            devDependencies: sorted(dev),
          },
          null,
          2,
        ) + "\n",
    },
    { path: ".gitignore", code: "node_modules\ndist\n" },
    {
      path: "README.md",
      code: `# ${title}\n\n\`\`\`bash\nnpm install\nnpm run dev\n\`\`\`\n\n${d.install.length ? `## Set-up\n\n${d.install.map((s) => `- ${s}`).join("\n")}\n\n` : ""}## How it is used\n\n${d.usage.trim()}\n`,
    },
  );
  const taken = new Set([...files.map((f) => f.path), ...d.assets.map((a) => a.path)]);
  return out.filter((f) => !taken.has(f.path));
}
