// A component's CSS variables: how they are read, written as a stylesheet and put in front of the build's files.
import { describe, expect, it } from "vitest";
import { cssVarsInput, cssVarsStylesheet, normalizeCssVars, undefinedCssVars, withCssVars } from "../src/css-vars";

describe("css vars (added 2026-11-30)", () => {
  it("adds the leading -- shadcn sometimes leaves out, and drops empty scopes", () => {
    expect(normalizeCssVars({ light: { background: "white", "--fg": " black " }, dark: {} })).toEqual({
      light: { "--background": "white", "--fg": "black" },
    });
    expect(normalizeCssVars({ light: {} })).toBeUndefined();
  });

  it("writes theme and light on :root and dark on .dark", () => {
    const css = cssVarsStylesheet({ theme: { "--a": "1px" }, light: { b: "red" }, dark: { b: "blue" } });
    expect(css).toBe(":root {\n  --a: 1px;\n  --b: red;\n}\n.dark {\n  --b: blue;\n}\n");
  });

  it("accepts plain values and refuses ones that break out or load", () => {
    expect(
      cssVarsInput.safeParse({ light: { "--ease": "linear(0, 0.5, 1)", "--font": 'var(--f, "Inter"), sans-serif' } })
        .success,
    ).toBe(true);
    for (const v of ["red;", "a { b }", "url(x.png)", "image-set(a 1x)", "@import x", "a<b", "a\\62"])
      expect(cssVarsInput.safeParse({ light: { "--x": v } }).success).toBe(false);
    expect(cssVarsInput.safeParse({ light: { "--x y": "1" } }).success).toBe(false);
  });

  it("leads the files with the variables and an entry standing in for the demo", () => {
    const files = [
      { path: "components/ui/band.tsx", role: "component", code: "export default function Band() {}" },
      { path: "demo/Default.tsx", role: "demo", code: "export default function Demo() {}" },
    ];
    expect(withCssVars(files, undefined)).toBe(files);
    const out = withCssVars(files, { light: { "--x": "1" } });
    expect(out.map((f) => [f.path, f.role])).toEqual([
      ["__pivot__/entry.tsx", "demo"],
      ["__pivot__/theme.css", "support"],
      ["components/ui/band.tsx", "component"],
      ["demo/Default.tsx", "demo"],
    ]);
    expect(out[0].code).toContain('import * as M from "../demo/Default";');
    expect(out[0].code).toContain('import "./theme.css";');
    // without a demo, the entry stands in for the component and keeps its role
    expect(withCssVars([files[0]], { light: { "--x": "1" } })[0]).toMatchObject({ role: "component" });
    expect(withCssVars([files[0]], { light: { "--x": "1" } })[0].code).toContain('"../components/ui/band"');
  });

  it("names the variables the code reads that nothing defines", () => {
    const files = [
      {
        path: "a.module.css",
        code: ".a { --ink: var(--text-secondary); padding: var(--space-8); color: var(--ink); width: var(--w); }",
      },
      { path: "a.tsx", code: 'const s = { "--w": 3 }; const t = { ["--h"]: 1 };' },
    ];
    expect(undefinedCssVars(files)).toEqual(["--text-secondary", "--space-8"]);
    expect(undefinedCssVars(files, { light: { "text-secondary": "red", "--space-8": "2rem" } })).toEqual([]);
  });
});
