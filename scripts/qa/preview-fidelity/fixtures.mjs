// The regression set's own component and its mutated copies (docs/preview-fidelity-plan.md, Phase 3). The code is
// PIVOT's (MIT, like the repo), written for this set: the five saved 21st components have no known licence, so their
// code stays in the PIVOT that holds them and the set reads it there (library.json).
//
// The base uses every construct #186 fixed, so a build that loses one of them produces a class with no CSS and turns
// the base's `clean` into `check`: arbitrary values with underscores and parentheses, data-[…] and [&>…] variants,
// v4's CSS-variable shorthand (bg-(color:--x), rounded-(--x)), shadcn's sidebar-* and chart-1…5 colours, and
// (added 2026-12-10) tw-animate-css's enter animation (animate-in, fade-in-0, zoom-in-95).
// The surface is tinted so the panel fills well over the 5% of the frame below which a render counts as empty.
// Each mutation adds one fault, and must come out `check` with exactly that signal, and nothing else.

const COMPONENT_PATH = "components/ui/fixture-panel.tsx";

const BASE = `"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

const sections = [
  { id: "overview", label: "Overview", bars: ["h-[40%] bg-chart-1", "h-[70%] bg-chart-2", "h-[55%] bg-chart-3"] },
  { id: "traffic", label: "Traffic", bars: ["h-[30%] bg-chart-4", "h-[85%] bg-chart-5", "h-[60%] bg-chart-1"] },
]

const Dot = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="12" cy="12" r="8" />
  </svg>
)

export function FixturePanel() {
  const [open, setOpen] = React.useState(sections[0].id)
  const current = sections.find((s) => s.id === open) ?? sections[0]
  /*EXTRA_HOOK*/
  return (
    <section className="grid min-h-[360px] w-[720px] grid-cols-[auto_minmax(0,1fr)] gap-4 rounded-(--fixture-radius) bg-sidebar p-4 text-sidebar-foreground">
      <nav className="flex flex-col gap-2">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-label={s.label}
            data-state={s.id === open ? "open" : "closed"}
            onClick={() => setOpen(s.id)}
            className={cn(
              "flex size-10 items-center justify-center rounded-md [&>svg]:size-5",
              "data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground",
            )}
          >
            <Dot />
          </button>
        ))}
      </nav>
      <div className="rounded-lg bg-(color:--fixture-surface) p-4 animate-in fade-in-0 zoom-in-95 duration-300">
        <h2 className="text-lg font-semibold">{current.label}</h2>
        <p className="text-sm text-muted-foreground">Last 7 days</p>
        {/*EXTRA_MARKUP*/}
        <div className="mt-6 flex h-40 items-end gap-3">
          {current.bars.map((b) => (
            <div key={b} className={cn("w-12 rounded-t-sm", b)} />
          ))}
        </div>
      </div>
    </section>
  )
}
`;

const DEMO = `import { FixturePanel } from "@/components/ui/fixture-panel"

export default function Page() {
  return (
    <main className="flex min-h-screen items-center justify-center p-8">
      <FixturePanel />
    </main>
  )
}
`;

const EMPTY_DEMO = `export default function Page() {
  return <main className="min-h-screen" />
}
`;

const CSS_VARS = {
  light: { "--fixture-surface": "oklch(0.9 0.03 250)", "--fixture-radius": "0.75rem" },
  dark: { "--fixture-surface": "oklch(0.25 0.02 250)", "--fixture-radius": "0.75rem" },
};

/** No signal at all. */
export const NO_SIGNALS = { errors: 0, blocked: [], unstyled: [], undefinedVars: [], empty: false };

const component = (code) => ({ path: COMPONENT_PATH, role: "component", language: "tsx", code });
const demo = (code) => ({ path: "demo/default.tsx", role: "demo", language: "tsx", code });
const withHook = (code) => BASE.replace("/*EXTRA_HOOK*/", code);
const withMarkup = (code) => BASE.replace("{/*EXTRA_MARKUP*/}", code);
const clean = (code) => code.replace("/*EXTRA_HOOK*/\n", "").replace("{/*EXTRA_MARKUP*/}\n", "");

/**
 * The cases: each has a slug, what it guards, its files, dependencies and CSS variables, and the verdict and signals
 * its build must report. Signals are compared whole: `errors` is a count, the others are compared as they are stored.
 */
export const CASES = [
  {
    slug: "base",
    guards: "the constructs #186 fixed still produce CSS",
    files: [component(clean(BASE)), demo(DEMO)],
    cssVars: CSS_VARS,
    expect: { verdict: "clean", signals: NO_SIGNALS },
  },
  {
    slug: "pinned-react",
    guards: "a pinned react still installs (#186: react-dom took ^19 and npm refused)",
    files: [component(clean(BASE)), demo(DEMO)],
    cssVars: CSS_VARS,
    npmDependencies: [{ name: "react", version: "19.1.0" }],
    expect: { verdict: "clean", signals: NO_SIGNALS },
  },
  {
    slug: "unknown-colour",
    guards: "a colour the theme doesn't have is reported as a class with no CSS",
    files: [
      component(clean(withMarkup(`<span className="mt-2 inline-block size-3 rounded-full bg-brand-9" />\n`))),
      demo(DEMO),
    ],
    cssVars: CSS_VARS,
    expect: { verdict: "check", signals: { ...NO_SIGNALS, unstyled: ["bg-brand-9"] } },
  },
  {
    slug: "undefined-variable",
    guards: "a CSS variable nobody defines is reported",
    files: [component(clean(BASE)), demo(DEMO)],
    cssVars: { light: { "--fixture-radius": "0.75rem" }, dark: { "--fixture-radius": "0.75rem" } },
    expect: { verdict: "check", signals: { ...NO_SIGNALS, undefinedVars: ["--fixture-surface"] } },
  },
  {
    slug: "blocked-image",
    guards: "a remote image is refused by the offline preview and reported by host",
    files: [
      component(
        clean(
          withMarkup(
            `<img src="https://images.example.com/avatar.png" alt="" className="mt-2 size-8 rounded-full" />\n`,
          ),
        ),
      ),
      demo(DEMO),
    ],
    cssVars: CSS_VARS,
    expect: {
      verdict: "check",
      signals: { ...NO_SIGNALS, blocked: [{ host: "images.example.com", count: 1 }] },
    },
  },
  {
    slug: "runtime-error",
    guards: "an error thrown while the page settles is reported",
    files: [
      component(
        clean(
          withHook(
            `React.useEffect(() => {\n    const t = window.setTimeout(() => {\n      throw new Error("fixture: thrown after mount")\n    }, 0)\n    return () => window.clearTimeout(t)\n  }, [])\n`,
          ),
        ),
      ),
      demo(DEMO),
    ],
    cssVars: CSS_VARS,
    expect: { verdict: "check", signals: { ...NO_SIGNALS, errors: 1 } },
  },
  {
    slug: "empty",
    guards: "a demo that renders nothing is reported as empty",
    files: [component(clean(BASE)), demo(EMPTY_DEMO)],
    cssVars: CSS_VARS,
    expect: { verdict: "check", signals: { ...NO_SIGNALS, empty: true } },
  },
];

/** Fixture provider ids sit far above 21st's, so they never meet a real component. */
export const FIXTURE_ID_BASE = 990_000_000;

/** The save_component input of a case (POST /api/components). */
export function caseInput(c, i) {
  return {
    provider: "21st",
    providerId: FIXTURE_ID_BASE + i + 1,
    name: `Fidelity fixture: ${c.slug}`,
    pageUrl: `https://21st.dev/@pivot-fixtures/components/${c.slug}`,
    author: { username: "pivot-fixtures", name: "PIVOT's regression set" },
    licence: { spdx: "MIT", source: "user" },
    files: c.files,
    ...(c.npmDependencies ? { npmDependencies: c.npmDependencies } : {}),
    ...(c.cssVars ? { cssVars: c.cssVars } : {}),
    description: `PIVOT's preview regression set: ${c.guards}.`,
    status: "fetched",
    replaceCode: true,
  };
}
