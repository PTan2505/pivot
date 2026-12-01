// The npm packages a component's code imports (packages/core/src/imports.ts): the preview build installs them when the
// saved list leaves them out, and save_component names them.
import { describe, expect, it } from "vitest";
import { importedPackages, missingDependencies, missingFilesLine, missingLocalFiles, packageOf } from "../src/imports";

describe("reading the imports", () => {
  it("names the package behind each kind of specifier, scoped ones and subpaths included", () => {
    expect(packageOf("motion/react")).toBe("motion");
    expect(packageOf("@radix-ui/react-slot")).toBe("@radix-ui/react-slot");
    expect(packageOf("@react-three/fiber/native")).toBe("@react-three/fiber");
    expect(packageOf("lucide-react")).toBe("lucide-react");
  });

  it("leaves out relative, aliased, built-in and URL imports", () => {
    for (const spec of [
      "./x",
      "../y",
      "/abs",
      "@/lib/utils",
      "~/z",
      "#internal",
      "node:fs",
      "fs",
      "path",
      "https://esm.sh/react",
    ])
      expect(packageOf(spec), spec).toBeNull();
  });

  it("finds runtime imports in script files only, once each, and skips type-only ones", () => {
    const files = [
      {
        path: "components/ui/card.tsx",
        code: `"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import * as THREE from "three";
import "@fontsource/inter";
import type { Props } from "some-types-only";
export { Slot } from "@radix-ui/react-slot";
export type { X } from "types-elsewhere";
import { cn } from "@/lib/utils";
const lazy = () => import("canvas-confetti");
const old = require("clsx");
import {
  a,
  b,
} from "multi-line-pkg";`,
      },
      { path: "README.md", code: 'import x from "not-code"' },
      { path: "demo.tsx", code: 'import { motion } from "motion/react";' },
    ];
    expect(importedPackages(files)).toEqual([
      "react",
      "motion",
      "three",
      "@fontsource/inter",
      "@radix-ui/react-slot",
      "canvas-confetti",
      "clsx",
      "multi-line-pkg",
    ]);
    expect(missingDependencies(files, [{ name: "three" }])).toEqual([
      "motion",
      "@fontsource/inter",
      "@radix-ui/react-slot",
      "canvas-confetti",
      "clsx",
      "multi-line-pkg",
    ]);
  });
});

describe("project files a save leaves out (added 2026-11-30)", () => {
  const band = `import { tokens } from "@/components/ui/band-utils/tokens";
import data from "@/components/ui/band-utils/data";
import styles from "@/components/ui/band-utils/band.module.css";
import { cn } from "@/lib/utils";
import type { Shape } from "@/components/ui/band-utils/types";
import { helper } from "./helper";
import { Icon } from "../icons";
import { motion } from "motion/react";
export { tokens } from "@/components/ui/band-utils/tokens";`;
  const files = (more: { path: string; code: string }[] = []) => [
    { path: "components/ui/band.tsx", code: band },
    { path: "demo.tsx", code: 'import Band from "@/components/ui/band";\nexport default () => <Band />;' },
    ...more,
  ];

  it("names each unsaved import once, with the file that imports it", () => {
    expect(missingLocalFiles(files())).toEqual([
      { spec: "@/components/ui/band-utils/tokens", from: "components/ui/band.tsx" },
      { spec: "@/components/ui/band-utils/data", from: "components/ui/band.tsx" },
      { spec: "@/components/ui/band-utils/band.module.css", from: "components/ui/band.tsx" },
      { spec: "./helper", from: "components/ui/band.tsx" },
      { spec: "../icons", from: "components/ui/band.tsx" },
    ]);
  });

  it("finds a saved file by extension, as an index file or as written, and leaves out type-only imports and lib/utils", () => {
    const all = files([
      { path: "components/ui/band-utils/tokens.ts", code: "" },
      { path: "components/ui/band-utils/data/index.tsx", code: "" },
      { path: "components/ui/band-utils/band.module.css", code: "" },
      { path: "./components/ui/helper.js", code: "" },
      { path: "components/icons.tsx", code: "" },
    ]);
    expect(missingLocalFiles(all)).toEqual([]);
  });

  it("says what is missing in one line", () => {
    expect(missingFilesLine([{ spec: "@/a", from: "x.tsx" }])).toBe(
      "The code imports a file from the project that isn't saved: @/a (imported by x.tsx).",
    );
    const many = Array.from({ length: 10 }, (_, i) => ({ spec: `@/f${i}`, from: "x.tsx" }));
    expect(missingFilesLine(many)).toMatch(
      /^The code imports 10 files .* aren't saved: .*@\/f7 \(imported by x\.tsx\), and 2 more\.$/,
    );
  });
});
