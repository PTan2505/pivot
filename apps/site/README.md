# PIVOT landing page

The public page that tells what PIVOT does by showing PIVOT design this very page, step by step as it scrolls, and ends on the install command. It is a static site, separate from the app: no API, nothing read from a PIVOT install, not part of the npm package. What it does is in [docs/SPEC.md](../../docs/SPEC.md) §24, how it looks in [DESIGN.md](../../DESIGN.md) ("Landing page").

```bash
pnpm site:dev     # http://127.0.0.1:4500
pnpm site:build   # writes apps/site/dist: serve that folder from any static host
pnpm --filter site preview   # serves the build on http://127.0.0.1:4501
```

## How it works

- **Stack:** React 19, Tailwind CSS 4 (`@tailwindcss/vite`) and framer-motion on Vite, TypeScript. The layout follows shadcn: components in `src/components/ui`, `cn()` in `src/lib/utils.ts`, the `@/` alias for `src/`. Icons are Lucide.
- **Prerendered:** `pnpm site:build` type-checks, builds the client, builds `src/entry-server.tsx` for Node and runs `prerender.mjs`, which renders the page to HTML in place of `<!--app-->` in `index.html`. A browser without scripts reads that HTML; with scripts, `src/main.tsx` hydrates it. Anything that only makes sense in the browser (the hero's wall) mounts after hydration.
- **States without motion:** a script in the head adds `js` to `<html>`. CSS in `src/index.css` shows every element marked `data-rest` at its end state without scripts and with reduced motion; `.motion-only` is hidden with reduced motion, `.js-only` without scripts, and `.nojs-only` shows only then. Pinned steps (`.track` with a sticky `.stick`) become plain sections in both cases.
- **Scroll motion:** each step reads its own progress with `useScroll` and maps it with `useMap` (`src/lib/motion.ts`), never with `useTransform(value, input, output)`: framer-motion hands that form to an accelerated scroll animation that reads the wrong progress inside pinned sections. Changing a step's height (`h-[420vh]`…) changes its pacing.
- **Played on reach:** Options, the Brief, Feedback, Approve and Build don't follow the scroll position: `usePlayOnReach(ref)` returns a play count (0 while armed, then 1, 2… each time the step is reached scrolling down) that a component's timers key on, and `useStagesReached(ref, progress, marks)` counts the marks a pinned step has passed (the Brief's notes). Both hold when scrolled back up and re-arm once the step is below the screen.
- **Steps:** `src/App.tsx` holds the page in order; the hero is `src/sections/hero.tsx` and the Brief `src/sections/brief.tsx`. `src/steps.ts` lists the steps and the three looks; `wearLook()` sets `html[data-look]`. `src/use-active-step.ts` drives the step rail.
- **Looks:** `src/index.css` holds Slate & Mint (dark, and light on `html[data-mode="light"]`), Editorial and Brutalist as custom properties on `html[data-look]`, exposed to Tailwind as colours (`bg-surface`, `text-ink2`, `bg-acc`…).
- **Pictures:** `src/assets/refs` holds twelve sample pages made for fictional brands (Halden, Orbit, Kōen, Volt, Fern, Atlas Journal, Saltline, Quarry, Maru, Studio Kerf, Stride, Tallyhouse), 872×545, listed in `src/refs.ts` with the four picks: the references never show a real company's site.
- `public/og.jpg` is the social preview at 1200×630. Shoot it again after changing the hero.
