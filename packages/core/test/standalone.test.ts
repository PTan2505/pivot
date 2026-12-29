// Can a saved design run by itself, and the project written around it (SPEC §25).
import { describe, expect, it } from "vitest";
import { projectFiles, standaloneLine, standaloneOf } from "../src/standalone";

const file = (path: string, role: string, code = "") => ({ path, role, code, language: "tsx" }) as never;
const design = (files: unknown[], dependencies: { name: string; version: string }[] = [], assets: string[] = []) => ({
  files: files as never[],
  dependencies,
  assets: assets.map((path) => ({ path })) as never[],
  install: [],
  usage: "Mount it.",
});
const REACT = [{ name: "react", version: "19.3.0" }];
const PAGE = file("src/Page.tsx", "component", 'import "./page.css";\nexport function Page() { return null; }\n');
const CSS = file("src/page.css", "style", '/* url("./old.png") */ .a { background: url(/bg.svg) }\n');
const DEMO = file(
  "src/demo.tsx",
  "demo",
  'import { Page } from "@/Page";\nexport default function Demo() { return <Page />; }\n',
);

describe("whether it runs by itself", () => {
  it("does when every file and package it asks for is there", () => {
    expect(standaloneOf(design([PAGE, CSS, DEMO], REACT, ["public/bg.svg"]))).toEqual({
      ok: true,
      missing: [],
      packages: [],
    });
  });

  it("names the files and packages it lacks, in scripts and stylesheets", () => {
    const s = standaloneOf(
      design(
        [
          PAGE,
          CSS,
          DEMO,
          file(
            "src/x.ts",
            "support",
            'import gsap from "gsap";\nimport type { T } from "./types";\nexport * from "./gone";\n',
          ),
        ],
        REACT,
      ),
    );
    expect(s.ok).toBe(false);
    expect(s.missing).toEqual([
      { spec: "/bg.svg", from: "src/page.css" },
      { spec: "./gone", from: "src/x.ts" },
    ]);
    expect(s.packages).toEqual(["gsap"]);
    expect(standaloneLine(s)).toMatch(/2 files aren't saved: \/bg\.svg .*gsap/);
  });

  it("doesn't without a demo, inside Next.js, or with nothing to open; tests don't count", () => {
    expect(standaloneOf(design([PAGE, CSS], REACT, ["public/bg.svg"])).reason).toMatch(/no demo page/);
    const next = file("src/demo.tsx", "demo", 'import Link from "next/link";\nexport default Link;\n');
    expect(standaloneOf(design([next], [...REACT, { name: "next", version: "16.0.0" }])).reason).toMatch(/Next\.js/);
    expect(standaloneOf(design([file("a.vue", "component")])).reason).toMatch(/no React component or HTML page/);
    const test = file("src/a.test.ts", "support", 'import { x } from "./nowhere";\nimport "vitest";\n');
    expect(standaloneOf(design([PAGE, CSS, DEMO, test], REACT, ["public/bg.svg"])).ok).toBe(true);
  });
});

describe("the project around it", () => {
  const byPath = (d: ReturnType<typeof design>) =>
    Object.fromEntries((projectFiles("Vet <desk>", "vet-desk", d) ?? []).map((f) => [f.path, f.code]));

  it("has what React needs, at the design's own versions, and renders its demo", () => {
    const p = byPath(design([PAGE, CSS, DEMO], REACT, ["public/bg.svg"]));
    const pkg = JSON.parse(p["package.json"]);
    expect(pkg).toMatchObject({
      name: "vet-desk",
      private: true,
      dependencies: { react: "19.3.0", "react-dom": "19.3.0" },
    });
    expect(pkg.devDependencies).toHaveProperty("vite");
    expect(p["main.tsx"]).toContain('import Demo from "./src/demo";');
    expect(p["main.tsx"]).not.toContain("page.css"); // Page.tsx asks for it already
    expect(p["index.html"]).toContain("Vet &lt;desk>");
    expect(JSON.parse(p["tsconfig.json"]).compilerOptions.paths).toEqual({ "@/*": ["./src/*"] });
  });

  it("serves an HTML design as it is, and never writes over the design's own files", () => {
    const p = byPath(design([file("index.html", "demo", "<main></main>"), file("package.json", "support", "{}")]));
    expect(Object.keys(p).sort()).toEqual([".gitignore", "README.md", "vite.config.js"]);
  });

  it("isn't made for a design that can't run by itself", () => {
    expect(projectFiles("A", "a", design([PAGE], REACT))).toBeNull();
  });
});
