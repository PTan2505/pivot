// The Copy menu's texts and the names `pivot-studio add` takes (SPEC §25).
import { describe, expect, it } from "vitest";
import {
  agentPrompt,
  allFiles,
  componentSource,
  demoFile,
  designSource,
  installCommand,
  mainFile,
  PROMPT_CODE_MAX,
  slugOf,
  tailwindTheme,
} from "../src/copy-code";
import type { ComponentMeta, MyDesignMeta } from "../src/types";

const design = (over: Partial<MyDesignMeta> = {}): MyDesignMeta => ({
  kind: "page",
  files: [
    { path: "Console.tsx", role: "component", language: "tsx", code: "export const Console = () => <main />;\n" },
    { path: "demo.tsx", role: "demo", language: "tsx", code: "export default 1;\n" },
    { path: "console.css", role: "style", language: "css", code: "main {}\n" },
  ],
  dependencies: [{ name: "react", version: "19.2.0" }],
  install: ["Load the font Manrope"],
  usage: "Mount it once.",
  tokens: [{ name: "--card", value: "#fff" }],
  source: {},
  assets: [{ path: "public/mark.svg", assetId: "a", sha256: "s", size: 10 }],
  codeSha256: "x",
  scan: { version: 1, codeSha256: "x", flags: [], hosts: [] } as MyDesignMeta["scan"],
  savedAt: "2026-12-28T00:00:00.000Z",
  codeSavedAt: "2026-12-28T00:00:00.000Z",
  ...over,
});
const component = (over: Partial<ComponentMeta> = {}) =>
  ({
    provider: "21st",
    providerId: 1,
    pageUrl: "https://21st.dev/x",
    author: { username: "ann" },
    licence: { spdx: "MIT", source: "agent" },
    files: [{ path: "components/ui/a.tsx", role: "component", language: "tsx", code: "a\n" }],
    npmDependencies: [{ name: "motion" }],
    registryDependencies: ["button"],
    codeSha256: "x",
    status: "fetched",
    fetchedAt: "2026-12-28T00:00:00.000Z",
    origins: [],
    ...over,
  }) as unknown as ComponentMeta;

describe("names for the command line", () => {
  it("come from the title, accents and all, and fall back to the id", () => {
    expect(slugOf("Vet clinic console (Warm)")).toBe("vet-clinic-console-warm");
    expect(slugOf("Quầy vé Đà Nẵng")).toBe("quay-ve-da-nang");
    expect(slugOf("控制台")).toBe("");
    expect(installCommand(designSource({ id: "id-1", title: "控制台" }, design()))).toBe(
      "npx pivot-studio@latest add id-1",
    );
  });

  it("keep the author's own command when there is one", () => {
    const c = componentSource({ id: "i", title: "A" }, component({ installCommand: "npx shadcn@latest add x" }));
    expect(installCommand(c)).toBe("npx shadcn@latest add x");
  });
});

describe("what is copied", () => {
  it("the main file, the demo, and every file under its path", () => {
    const s = designSource({ id: "i", title: "Console" }, design());
    expect(mainFile(s).path).toBe("Console.tsx");
    expect(demoFile(s)?.path).toBe("demo.tsx");
    const all = allFiles(s);
    for (const f of s.files) expect(all).toContain(`### ${f.path}`);
    expect(all).toContain("```css\nmain {}\n```");
  });

  it("a fence longer than any inside the code", () => {
    const s = designSource(
      { id: "i", title: "Docs" },
      design({ files: [{ path: "a.md", role: "component", language: "md", code: "```js\n1\n```\n" }] }),
    );
    expect(allFiles(s)).toContain("````md\n```js\n1\n```\n````");
  });
});

describe("the prompt for an agent", () => {
  it("holds the code, the set-up and how to fit any stack", () => {
    const p = agentPrompt(designSource({ id: "i", title: "Console" }, design()));
    for (const part of [
      "npm install react@19.2.0",
      "Load the font Manrope",
      "Mount it once.",
      "**Vue, Svelte, Angular, plain HTML or anything else:** keep the CSS as it is",
      "export const Console",
      "--color-card: var(--card)",
      "`public/mark.svg`",
    ])
      expect(p).toContain(part);
  });

  it("points to the files instead of pasting a large design", () => {
    const code = "x".repeat(PROMPT_CODE_MAX + 1);
    const p = agentPrompt(
      designSource(
        { id: "abc", title: "Big console" },
        design({ files: [{ path: "Big.tsx", role: "component", language: "tsx", code }] }),
      ),
    );
    expect(p.length).toBeLessThan(5000);
    expect(p).toContain("npx pivot-studio@latest add big-console");
    expect(p).toContain("`get_my_design` with id `abc`");
  });

  it("is the author's own for a component that has one, under a warning when the code was rejected", () => {
    const rejected = { verdict: "rejected", notes: "sends data", codeSha256: "x", reviewedAt: "2026-12-28" } as const;
    const p = agentPrompt(
      componentSource({ id: "i", title: "A" }, component({ prompt: "Paste this", review: rejected })),
    );
    expect(p).toMatch(/^> \*\*Stop:\*\* .*sends data\n\nPaste this$/);
    expect(agentPrompt(componentSource({ id: "i", title: "A" }, component()))).toContain("licence MIT");
  });
});

describe("tokens for Tailwind", () => {
  it("name colours, radii, fonts and sizes, and leave the rest", () => {
    const css = tailwindTheme([
      { name: "--color-ink", value: "#111" },
      { name: "--ground", value: "oklch(0.98 0.01 90)" },
      { name: "--r-panel", value: "18px" },
      { name: "--font", value: '"Manrope", sans-serif' },
      { name: "--text-lg", value: "1.25rem" },
      { name: "--ease-out", value: "cubic-bezier(0.2, 0, 0, 1)" },
      { name: "--shadow", value: "0 1px 2px #0002" },
    ]);
    expect(css).toBe(
      "@theme inline {\n  --color-ink: #111;\n  --color-ground: var(--ground);\n  --radius-panel: var(--r-panel);\n  --font-sans: var(--font);\n  --text-lg: 1.25rem;\n}\n",
    );
    expect(tailwindTheme([{ name: "--z", value: "3" }])).toBe("");
  });
});
