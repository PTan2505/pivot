# Preview fidelity: know when a component's preview doesn't look like 21st's

Approved on 2026-12-09 with the recommended answers below. Phase 1 built on 2026-12-09; Phase 2 built the same day: its MCP and skill parts, then its UI from the owner's approved design. Phase 3 built on 2026-12-10, and Phase 4 the same day (see Progress).

## Why

The owner wants PIVOT's preview of a saved 21st.dev component to look like the preview on 21st.dev. On 2026-12-09 two components the owner picked (Rail Panel Sidebar, Chat Sidebar) rendered differently: one with its columns stacked, one with no colours and then no preview at all. #186 fixed the four causes, and an audit of the five saved components showed the first cause in three of them. Each was found only because the owner noticed.

PIVOT can't promise that every preview matches, because some differences come from things PIVOT doesn't control:

- 21st renders in its own sandbox, with its own fonts, theme and frame size.
- 21st's image is sometimes taken in the middle of an animation, or inside 21st's dashed frame.
- PIVOT's preview has no network on purpose (third-party code), so remote images and web fonts don't load.

What PIVOT can do is **notice a difference as soon as a build finishes** and say so to the owner and to the agent, before the component is built into a project. It should also catch a regression in the build itself before it ships.

## What a pixel score can and can't do (tried on 2026-12-09)

A prototype rendered each preview in the light theme at the size of 21st's image, trimmed both pictures to their content, and compared small grey thumbnails (SSIM):

| Component          | Before #186                 | After #186 |
| ------------------ | --------------------------- | ---------- |
| Rail Panel Sidebar | 0.714                       | 0.825      |
| Chat Sidebar       | 0.002 (no colours, trimmed) | 0.322      |

The score ranks a broken build below a fixed one, but its level depends too much on the component to set one threshold. So the score only orders and explains. **Deterministic signals** decide when PIVOT warns, and **the agent looks at both pictures**, which it already can.

## Phase 1: signals from every build

Recorded on the preview state (`meta.component.preview.fidelity`), on local and cloud builds alike. This covers the build in `build-page.ts` and the pictures in `record-page.ts`, so the cloud builder gets the same code through `builder/build.mjs`.

Signals:

- **Runtime errors:** `pageerror` and `console.error` while the page loads and settles (first 5, trimmed).
- **Blocked requests:** URLs the preview's no-network rule refused (images, fonts, scripts), by host.
- **Unstyled classes:** class candidates that look like Tailwind (a utility prefix, a variant, or brackets) but produced no CSS. Tailwind already says which candidates it used, so this is the list it didn't.
- **Undefined CSS variables:** `undefinedCssVars` already finds them on save. The build records them too.
- **Empty or tiny render:** the settled page's content box is under 5% of the frame, or the page shows one colour.
- **Score:** the comparison above, when 21st's image can be read, in the light theme at the image's size. It is shown as a number and never decides alone.

The verdict is one of:

- `clean`: no signal;
- `check`: at least one signal, each listed in plain words ("3 classes produced no CSS: `…`", "2 images blocked from images.unsplash.com");
- `unknown`: no 21st image, or the build failed.

## Phase 2: tell the agent and the owner

- **MCP:**
  - `save_component` and `get_saved_component` return the verdict, its signals, and links to both pictures (PIVOT's light screenshot at 21st's size, and 21st's image).
  - the two pictures themselves, as images, the way `get_reference_images` returns a reference's screenshots, so the agent can look at them.
  - On `check`, the result says: look at both pictures before building, and tell the user what differs.
- **Skill** (`pivot:design` §9 step 3, the code review): one more step. Compare PIVOT's preview with 21st's image, and on `check` name the differences to the user before the first edit to the project. A difference the build can't explain is reported, not hidden.
- **UI, component page:** a quiet line under the preview when the verdict is `check` (for example "Looks different from 21st's preview · 3 classes unstyled"), opening a side-by-side view of the two pictures with the signals listed. This is a new UI element, so it goes through the design workflow first: mockups in PIVOT and the owner's approval before any build.

## Phase 3: a regression set

`scripts/qa/preview-fidelity/` builds a fixed set of components and checks their verdicts and scores against stored expectations:

- the five saved components (their code copied into fixtures with their licence noted, or read from a scratch PIVOT);
- **mutated copies** that must come out as `check`: a class removed from the theme, an arbitrary-value class, a pinned `react`, a blocked image. These need no 21st retrievals.

It runs against a scratch PIVOT only (`scratch-guard.mjs`), before each release, and in CI when Chromium is available there.

## Phase 4: close the gaps the signals find

Each gap is its own small fix, decided from what Phase 1 reports on real components. Known candidates:

- **Registry CSS:** the registry item's `css` and `tailwind` fields (keyframes, custom animations), if 21st returns them. Check what `get_component` gives first; #174 saves every field it gives.
- **`tw-animate-css`:** for shadcn's `animate-in`, `fade-in`, `zoom-in`… classes.
- **Remote images:** inline images at build time from a fixed list of hosts. This weakens the no-network rule, so it is the owner's call (see below).

## The owner's decisions (2026-12-09)

1. **On `check`:** warn only. The agent tells the user what differs and goes on; it doesn't stop to ask.
2. **Remote images:** the preview stays fully offline for now.
3. **Regression set:** saved components and mutated copies only, no 21st retrievals spent.

## Not in scope

- Matching 21st's frame, fonts and animation timing pixel for pixel.
- Re-fetching a component from 21st automatically when its preview differs.
- Changing how a component is built into a project. The project's own design system still decides that (`pivot:design` §9).

## Progress

| Phase                           | State |
| ------------------------------- | ----- |
| 1. Signals from every build     | built |
| 2. Tell the agent and the owner | built |
| 3. Regression set               | built |
| 4. Close the gaps               | built |

### Phase 1 report (2026-12-09)

- **Built:** `packages/core/src/fidelity.ts` (signals, score, verdict), run after every component build: locally in `preview-build.ts`, on the cloud builder in `builder-runner.ts` (the job's optional `check`, the result's optional `fidelity`). Stored as `meta.component.preview.fidelity`; SPEC §21 "Fidelity check".
- **Changed from the plan:** unstyled classes are read from the code's class strings against the page's CSS, rather than from Tailwind's unused candidates: Tailwind's candidate list is every token in the code, prose included, so it can't tell a class from a word. Only Tailwind utilities are reported. Undefined variables are found the same way at build time, with the page's CSS counted as a definition. The score's trim leaves out a thin frame along the edges, since 21st draws a dashed one on some pictures.
- **Tested:** `test/fidelity.test.ts` (12: signals, verdicts, and Chromium on real pages: errors, refused hosts, empty render, score at 1× and 2×); the cloud and local build tests carry the report through.
- **On scratch** (the five saved components, copied from the real PIVOT by GET, plus a broken copy):

  | Component             | Verdict | Score | Note                                                                          |
  | --------------------- | ------- | ----- | ----------------------------------------------------------------------------- |
  | Interactive Accordion | clean   | 0.949 |                                                                               |
  | Chat Sidebar          | clean   | 0.804 | 0.182 before the edge-frame fix                                               |
  | Rail Panel Sidebar    | clean   | 0.723 | 0.418 before the edge-frame fix                                               |
  | Stats Band            | clean   | 0.341 | 21st's picture was taken mid-animation; the build matches                     |
  | Testimonial Carousel  | check   | 0.297 | 4 avatars from cdn.21st.dev refused: the offline preview shows a broken image |
  | Rail (broken copy)    | check   | 0.723 | 2 unstyled classes, 1 undefined variable, 1 refused host: all found           |

  The broken copy scores like the real one: the score can't be the judge, as planned.

### Phase 2 report (2026-12-09): MCP and skill

- **Built:** the check keeps its two pictures (`preview-check`, PIVOT's screenshot as checked; `preview-reference`, 21st's image) in `fidelity.images`, on local and cloud builds (the builder uploads `check.png`; PIVOT fetches 21st's image itself). `get_saved_component` and `save_component` give the verdict and its reasons; `get_reference_images` with `which: "preview"` sends both pictures with the verdict (`packages/mcp-tools/src/preview-check.ts`). `pivot:design` §9 step 3 compares them before the first edit. SPEC §21 "Fidelity check".
- **Tested:** core (the pictures stored, replaced by the next build, kept after a failed one; the cloud screenshot through R2), MCP (every verdict, building, older code, no check, both pictures in order, nothing to show), the skill step. `pnpm check` passes.
- **On scratch,** through the built MCP server: the broken Rail copy answers `check` with its three reasons and the instruction to compare and tell the user; `which: "preview"` returns 21st's picture (caught mid-transition between two panels) and PIVOT's settled one.
- **Not built yet:** the quiet line under the preview on the component's page and the side-by-side view. It is new UI, so it goes through mockups in PIVOT and the owner's approval first.

### Phase 2 report (2026-12-09): the owner's view

- **Designed** in PIVOT (design session `877495cf`, `pivot:redesign`, Major): three directions after `ui-ux-pro-max` and `animate` reviewed the brief (the wipe direction was dropped: the signals aren't visual and 21st's picture can be mid-animation). The owner approved version 3, "Inspector row, dialog".
- **Built:** `PreviewCheckRow` and its dialog in `apps/web/src/components/component-detail.tsx`, placed after PIVOT's scan row by `resource-detail.tsx`. The line under the preview from the plan became an inspector row, as approved. SPEC §21 "For the owner", DESIGN.md "Component page".
- **Checked on scratch** (Playwright, real clicks and keys): the broken Rail copy shows "May differ from 21st's preview · 4 signals"; Compare opens both pictures (1164 × 872 each) and three rows; Escape and the scrim close it and focus returns to Compare; no layout shift, no horizontal scroll at 1440, 768, 390 and 320; Compare and × are 44px tall on phones; a picture that fails to load keeps its slot; a `clean` component shows no row; with reduced motion the dialog appears at once.

### Phase 3 report (2026-12-10)

- **Built:** `scripts/qa/preview-fidelity/` (`run.mjs`, `fixtures.mjs`, `compare.mjs`, `library.json`). It saves or rebuilds each component on a scratch PIVOT (`scratch-guard.mjs`; it refuses the real one), waits for the builds and compares each report: verdict, signals (errors as a count, the lists whole) and, for library components, the score within ±0.05 and both kept pictures. `run.mjs seed <from> <scratch>` copies the library components from another PIVOT on this machine, reading it with GET only. CONTRIBUTING step 5 asks for a run on preview build changes and before each release.
- **Changed from the plan:**
  - The five saved components have no known licence, so their code isn't copied into the repo: `library.json` holds their ids and expected results, and the code is read from the scratch PIVOT.
  - The mutated copies are of PIVOT's own fixture (MIT), not of the saved components. The fixture uses every construct #186 fixed and must stay `clean`, so a build regression shows as a class with no CSS. Pinned `react` is a `clean` case too (the regression is a failed install). The other five mutations must come out `check` with exactly their one signal: a colour missing from the theme, an undefined variable, a refused image, a runtime error, an empty render. An arbitrary-value class is covered by the base.
  - No CI run: the repository's CI runs only the npm release check, with no Chromium or test job. The unit tests (`packages/mcp-tools/test/preview-fidelity-set.test.ts`: the comparison, the fixtures' shape, `library.json`) run in `pnpm test`.
- **On scratch:** 12 of 12 pass on the current build (Interactive Accordion scores 0.966 now, 0.949 in Phase 1). With two #186 fixes undone on purpose (the second candidate pass and the matching `react-dom` pin), 10 of 12 fail as they should: every fixture reports the four arbitrary-value and shorthand classes unstyled, pinned `react` and Chat Sidebar fail to install (ERESOLVE), Rail Panel Sidebar loses `grid-cols-[auto_minmax(0,1fr)]` and its score drops to 0.609, and Testimonial Carousel loses `transition-[width,background-color]`. Accordion and Stats Band don't use those constructs and pass.
- **The first run found a fixture problem, not a product one:** the fixture's near-white surface covered under 5% of the frame, so every case read as empty. The surface is now tinted.
- **Not covered:** the cloud builder (`builder/build.mjs`) shares the build code but isn't run by the set; a scratch PIVOT builds on the machine.

### Phase 4 report (2026-12-10)

- **Registry CSS: nothing to close.** 21st's `get_component` (checked on Stats Band, one free retrieval) returns the component and demo code, description, preview link, install command and dependencies: no `css` or `tailwind` field. The registry item behind the install command needs the user's 21st key, which PIVOT never holds. None of the five saved components has a `@keyframes` rule PIVOT drops (Chat Sidebar's one is in its own code and is built).
- **`tw-animate-css`: closed.** The preview's Tailwind build imports it, as shadcn's set-up does, so `animate-in`, `fade-in-0`, `zoom-in-95`, `slide-in-from-*` and the `animate-out` variants are styled. It is a pinned dependency of `@pivot/core`, `pivot-studio` and the cloud builder (`builder/package.json`), found by path from the server's folder (its package exports only a `style` condition). A cloud builder set up earlier builds without it until `pivot-studio builder setup` runs again; the fidelity check then reports `animate-in` as a class with no CSS. None of the five saved components uses these classes, so their verdicts and scores don't change; the regression set's base fixture now uses them, so losing the stylesheet fails it.
- **Remote images: not done,** by the owner's decision (the preview stays fully offline). Testimonial Carousel stays `check` for its four refused avatars.
- **Tested:** `preview-build.test.ts` (the classes compile with `@keyframes enter`; the stylesheet is found by path). With the stylesheet held back on purpose, the fidelity check reports `animate-in` for the fixture's class string, and nothing with it. The regression set passes 12 of 12 on scratch, scores unchanged.
