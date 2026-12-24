# PIVOT landing page

The public page that tells what PIVOT does by showing PIVOT design this very page, step by step as it scrolls, and ends on the install command. It is a static site, separate from the app: no API, nothing read from a PIVOT install, not part of the npm package. What it does is in [docs/SPEC.md](../../docs/SPEC.md) §24, how it looks in [DESIGN.md](../../DESIGN.md) ("Landing page").

```bash
pnpm site:dev     # http://127.0.0.1:4500
pnpm site:build   # writes apps/site/dist: serve that folder from any static host
pnpm --filter site preview   # serves the build on http://127.0.0.1:4501
```

## How it works

- **Stack:** React 19, Tailwind CSS 4 (`@tailwindcss/vite`) and three.js on Vite, TypeScript. Icons are Lucide, `@/` is `src/`, `cn()` is in `src/lib/utils.ts`.
- **Prerendered:** `pnpm site:build` type-checks, builds the client, builds `src/entry-server.tsx` for Node and runs `prerender.mjs`, which renders the page to HTML in place of `<!--app-->` in `index.html`. A browser without scripts reads that HTML; with scripts, `src/main.tsx` hydrates it.
- **Two layouts:** a script in the head adds `gl` to `<html>` when the browser has WebGL2, motion isn't reduced and the window has room (portrait, or at least 768 × 560). `FITS` in `stage.tsx` holds the same conditions and follows them while the page is open. With `gl`, steps are tall and their words pinned over the scene; without it, each step is a plain section with a still picture. Tailwind variants say which: `gl:` / `flat:`, and `tall:` / `wide:` for the portrait and landscape compositions. `src/components/stage.tsx` loads the scene, adds `ready` when it runs and takes `gl` off when it can't.
- **Overlapping steps:** with `gl`, neighbouring steps overlap by a screen (`.scene` in `src/index.css`), so the words of both are in place while they fade. `marks` in `stage.ts` holds each step's scroll range without the overlap.
- **The page:** `src/App.tsx` in order, the steps in `src/sections/steps.tsx`, the page the model turns into in `finished-page.tsx`, the commands in `install.tsx`.
- **The scene** (`src/scene`): `stage.ts` runs it (scroll, input, what each step shows), `script.ts` holds the steps' scroll marks and camera keys, `page-model.ts` builds the model from the measured finished page, `objects.ts` the keypad, rack, pins and the approve button, `studio.ts` the renderer and lights. The stage finds its elements by data attributes: `data-scene` (a step), `data-words`, `data-part` (what the model copies), `data-tag` and `data-note` (labels it places), `data-hit` (the buttons it lays over objects).
- **State:** `src/page-state.ts` holds what the visitor chose, read by React with `usePage()` and written by the stage. Colours, sizes and corners are attributes and variables on `<html>`, read by both the CSS and the model.
- **Letters:** `src/scene/glyphs.json` holds the outlines of the headline's letters. After changing the headline or a font, run `pnpm --filter site glyphs`.
- **Pictures:** `src/assets/refs` holds twelve sample pages made for fictional brands, 872×545, listed in `src/refs.ts` with the four picks: the references never show a real company's site. `src/assets/stills` holds each step's object in dark and light. `public/og.jpg` is the social preview at 1200×630. Shoot the stills and the preview again after changing an object or the hero.
