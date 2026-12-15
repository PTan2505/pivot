# Design quality: fonts, copy, style DNA, Canvas UI, project memory and tweaks

Proposed on 2026-12-13 from a review of the RoboNuggets guide "25 tricks to level up Claude Design" against PIVOT. The owner approved all six items the same day ("làm hết cả 6 mục trên"). UI changes still go through the design workflow: nothing in Phase 5 is built before the owner approves a direction in PIVOT.

## Why

PIVOT already covers most of the guide: the reference library and extension (tips 10, 25), DESIGN.md drafting (01), impeccable in QA (11), 21st.dev, React Bits and Magic UI (13, 14), GSAP for advanced motion (21), and saved designs and projects (09). What the guide adds, and PIVOT lacks:

- **Fonts** are the quickest tell of a generated site (05), and the slop check never looks at them.
- **Copy** that reads as AI-written loses the visitor even when the visuals are right (06, 12). The checklist has one line for "generic or placeholder copy", and no specialist owns copy.
- **Icons:** agents draw poor icons (16, 17). The checklist only checks that the icon set matches.
- **A reference's design system** (01, 02, 07): PIVOT keeps screenshots, but not the fonts, colours and radii a page actually uses, so a brief guesses them from pixels.
- **Canvas UI** (15) is a free, shadcn-compatible effects catalog that `search_external` doesn't cover.
- **Earlier decisions in a project** (09): sessions are now filed by project (design-projects-plan.md), but a new session doesn't look at what was approved there before.
- **Tweaks** (23): the owner can pin notes on a mockup but can't nudge a size or a colour and see it.

Not taken: paid image and video generation (08, against free-first), Apple's HIG as a skill (20, the `ux` role and the 44px rule cover it), video motion graphics (24, outside UI design), Lordicon (18, its free licence requires a credit line on the site).

## Phases

Phases 1 to 4 change no UI layout and are built on `feat/design-quality`. Phase 5 is UI and follows the design workflow on its own branch.

### Phase 1: type, copy and icon rules in the design workflow (items 1 and 5)

`plugin/skills/design/SKILL.md` (and `pivot:redesign` where it repeats the rules):

- **Brief:** three new lines.
  - **Type:** the typefaces, where they come from (the project's DESIGN.md, a reference's style, a font the user named) and their licence. A free source for a new font: Fontshare (ITF Free Font License) or Google Fonts; never a default the project didn't choose.
  - **Copy:** the headline, CTA and first-screen patterns taken from the references, and the words to avoid.
  - **Icons:** the project's icon set; with none, one open-licence set (Lucide, Tabler, Phosphor, or an Iconify pack in one style), as SVG. Never drawn by the agent.
- **Slop checklist:** three new checks.
  - a default typeface (Inter, Geist, Roboto, Arial, the system stack) the project's DESIGN.md didn't choose;
  - an icon drawn by the agent, or icons from two sets;
  - copy that reads as AI-written: "it's not X, it's Y" reveals, "no X, no Y, no Z" lists, stacked superlatives, vague verbs ("unlock", "elevate", "seamless"), and one idea spread over several lines.
- **Earlier decisions in the project (§1):** before the options checkpoint, list this folder's project sessions (`get_design_session` without an id). For each `done` or `approved` session on the same repo, read its approved direction. The brief gets a **Project decisions** line naming what this design keeps from them (type, colour, density, motion level) with each session's id. A departure from one is stated in the brief, not made silently.
- `get_design_session`'s listing already shows each session's status; the agent reads the ones that count with their id, which gives the approved version and its note. No API change.

Tests: `packages/mcp-tools/test/skills.test.ts` checks the new rules are present.

### Phase 2: Canvas UI in `search_external` (item 6)

- A fourth direct provider, `canvasui` (Canvas UI, canvasui.dev), indexed like the others from its shadcn registry (`https://canvasui.dev/r/registry.json`, 480 items on 2026-12-13, one entry per framework and renderer). PIVOT keeps one result per effect (the React, WebGL build) and links its docs page (`/docs/components/<name>`), read from `llms.txt`.
- Its licence is **MIT + Commons Clause**: free to use in products, not to resell or redistribute the components. Results say so; it is not called open source.
- The setting that switches providers on and off lists it, on by default like the others.
- Sources: Fontshare, Iconify, Creators Toolbox and Refero Styles join `known-sources.ts`, so saving one fills in its details. Nothing is added to anyone's library by itself.

Tests: the provider's parser against a trimmed copy of the registry and `llms.txt` (no network in tests).

### Phase 3: a reference's style (item 2)

When a page is captured (desktop, not motion), PIVOT reads the page's own styles in the same browser, after the full-page shot:

- **Type:** the font families actually rendered for headings, body and buttons (the first family the page loaded, from `document.fonts`), with their sizes, weights and line heights; the type scale as the distinct heading sizes.
- **Colour:** the page background, the main text colour, and up to six accent colours, weighted by the area they cover (backgrounds, buttons, links), as hex.
- **Shape:** the most used border radii, and whether it uses shadows, borders or neither on cards.
- **Spacing:** the most common gaps between sections.

It is stored in the resource's existing `meta` (`meta.style`, with the date it was read): no migration. A capture that can't read it saves the reference as before.

- `get_reference` returns it as a **Style** block, and the brief can quote real values ("Inter Display 56/60, #0B0B0F, radius 12") instead of guessing from pixels.
- Search: font family names join the reference's search text, so `search_references` finds "Söhne" or "Geist".
- Older references get it on their next capture or retake.

Tests: the extraction against local fixture pages (a known font, colours and radii) through the capture tests' local server.

### Phase 4: a `copy` role in the skill stack (item 3)

- `STACK_ROLES` gains `copy`; its built-in default is `copywriting`. The owner can name another skill (their own tone-of-voice skill, `copy-editing`) or none, in Settings › Design stack and per project, as for the other roles.
- Label rules: skills named or described as copywriting, copy editing, UX copy, tone of voice or humanizer get the `copy` label.
- `specialists.md`:
  - **Brief:** for a new design or a Major redesign of a page with marketing or onboarding copy, the `copy` skill reads the brief and the references' copy and gives the copy rules for the brief's **Copy** line.
  - **QA:** it reviews the built page's text with the slop checklist's copy check.
  - App screens with only labels and short UI text skip it, with the reason on the checkpoint line.
- The Settings list shows the new role through the existing row component; no layout change.

Tests: core stack resolution with the new role, label rules, MCP `get_design_stack`.

### Phase 5: UI, through the design workflow (items 2 and 4)

One `pivot:design` session covering two surfaces, then a build on its own branch once the owner approves a direction:

- **Reference page:** a Style block showing what Phase 3 stored (type, colour swatches, radii), with a copy action that copies it as text for a chat.
- **Mockup tweaks** on a design session's version:
  - when the agent saves a round, it may declare a version's tweakable values: CSS custom properties with a label, a kind (length, number, colour) and a range (`save_design_mockups` gains an optional `tweaks` per version);
  - the session page shows sliders and colour fields for them, applied live to the version's render;
  - **Send as feedback** saves the chosen values as a feedback item, so the next round bakes them into the code; nothing is changed by the sliders alone.

## Order and checks

1. Phase 1, Phase 2, Phase 3 and Phase 4 on `feat/design-quality`, one PR into `dev`. Plugin version raised; `pivot-studio` covered by the pending 0.10.0 if it is still unreleased, otherwise 0.11.0.
2. Phase 5: design session, the owner's approval in PIVOT, then build on `feat/mockup-tweaks`.

Each phase: `pnpm check`; Phases 2 to 4 also tried end to end on the scratch PIVOT (port 4400), never the real one.

## Progress

| Phase | State                                       |
| ----- | ------------------------------------------- |
| 1     | Done (PR #195)                              |
| 2     | Done (PR #195)                              |
| 3     | Done (PR #195)                              |
| 4     | Done (PR #195)                              |
| 5     | Done on `feat/mockup-tweaks`, not committed |

### Phase 1 — Type, copy, icons and earlier project decisions (2026-12-13)

- Status: Done
- Existing functionality reused: `get_design_session` without an id (the session listing already shows each session's repo and status), the brief template and the §10 slop check.
- Files changed: `plugin/skills/design/SKILL.md` (§1 earlier decisions, the brief's Project decisions, Type, Copy and Icons lines and their rules, four slop items), `plugin/skills/redesign/SKILL.md` (§1 step 5, path B's brief), SPEC §1 row 46 and the slop checklist text.
- Checks run and results: `packages/mcp-tools/test/skills.test.ts`, new block "type, copy, icons and earlier project decisions"; all pass.
- Manual verification: none (skill text; the tests pin the rules).
- Remaining issues: none.

### Phase 2 — Canvas UI and new sources (2026-12-13)

- Status: Done
- Existing functionality reused: the direct-provider pipeline of `external-search.ts` (R2 catalog, sitemap check, `metadataAndLink` for Commons Clause licences), `known-sources.ts`.
- Files changed: `external-search.ts` (provider `canvasui`: one result per effect from its `-react` entry, linked to its docs page), `types.ts` (`DIRECT_PROVIDER_IDS`), `known-sources.ts` (canvasui.dev, tabler.io, creatorstoolbox.com), fixtures `canvasui-registry.json` and `canvasui-sitemap.xml`, MCP descriptions and READMEs, SPEC §18.
- Checks run and results: `external-search.test.ts` 17/17 (new: one result per effect, a page missing from the sitemap links to `/components` unverified). The real registry (downloaded 2026-12-13) gives 40 effects out of 480 entries, every docs link in the sitemap; searches for "ascii", "text", "three.js" find them by title and description.
- Manual verification: on the scratch PIVOT, `GET /api/search/providers` lists Canvas UI with its licence; a live search reports it unavailable because the scratch PIVOT has no R2, as for the other catalogs.
- Remaining issues: the live R2 sync of Canvas UI runs first on the owner's PIVOT.

### Phase 3 — A reference's style, read at capture (2026-12-13)

- Status: Done
- Existing functionality reused: the desktop capture's Playwright page, `resources.meta` (no migration), library search, `get_reference`.
- Files changed: new `packages/core/src/page-style.ts` (in-page read, validation, text lines), `capture.ts` (read after the desktop shot, not for motion or mobile captures), `resources.ts` (`setResourceStyle`, search by font name), `types.ts` (`PageStyle`), `packages/mcp-tools/src/tools.ts` (`get_reference` returns the style and its lines), SPEC §1 row 47 and §12.
- Checks run and results: `page-style.test.ts` 7/7; `capture-flow.test.ts` "reads the page's fonts, colours, radii and cards…" passes on a page whose white `body` is covered by a dark wrapper, and fails when the covered-fill rule is removed; `tools.test.ts` style test passes.
- Manual verification: scratch PIVOT, linear.app captured. The first read said background `#ffffff` with `#08090a` as an accent (Linear paints `body` white under a dark frame). Fixed: the background is now the colour painted at the first screen's edges, and a fill hidden under another layer no longer counts. The retake read background `#08090a`, text `#8a8f98`, Inter Variable 72/72 510 headings, radii pill, 8px, 20px, bordered cards, 128px section padding; searching "Inter Variable" finds it.
- Remaining issues: the read is heuristic; a page that shows its brand colour only in images reports no accent.

### Phase 4 — A copy role in the skill stack (2026-12-13)

- Status: Done
- Existing functionality reused: `STACK_ROLES`, `BUILT_IN_STACK`, the rule labels, Settings › Design stack's role cards.
- Files changed: `types.ts` (`copy`, built-in `copywriting`), `skill-labels.ts` (copywriting, copy-editing, ux-copy, humanizer, tone-of-voice skills are `copy`), `stack-tools.ts` (label meaning), `design-stack-section.tsx` (five cards: five columns from `lg`, three from `sm`, the fifth spanning the row on a phone), the design, redesign and skills skills, `specialists.md`, SPEC §1 rows 44 and 48 and §23, DESIGN.md.
- Checks run and results: `skill-stack.test.ts` 13/13 (copy labels; five roles resolved); mcp-tools 409/409 after `pnpm mcp:build`.
- Manual verification: scratch PIVOT, `GET /api/design/stack` resolves five roles with `copy → copywriting`; Settings › Design stack shows five cards at 1440 (one row, 157px each) and at 390 (two columns, the copy card full width), no sideways scroll.
- Remaining issues: none.

### Phase 5 — Style sheet and mockup tweaks (2026-12-13)

- Status: Done
- Design session: `d3ae7239` in PIVOT. Round 1 had two versions; the owner approved version 2, "Style sheet + tweaks inside Feedback", in PIVOT (no note). Specialists: `ui-ux-pro-max` on the brief (partly adopted), `animate` on the motion (adopted: snap on input, the changed dot and Copy style's icon cross-fade, a 200ms reset), both recorded in the brief.
- Existing functionality reused: Phase 3's `meta.style` and its text lines (`pageStyleLines`, now shared through `pageStyleOf`), the full-screen view's drawer and per-version feedback drafts (`sessionStorage`), Send to Claude and the feedback API, the watcher, backups.
- Files changed: new `packages/core/src/mockup-tweaks.ts` (declared tweaks checked, values written as CSS, sent tweaks checked against the version), migration `0017` (`tweaks` on `design_mockups` and `design_feedback`, additive), `design.ts` (save, digest only when a round has tweaks), `design-feedback.ts`, `backup.ts`, `capabilities.ts` (`design.tweaks`), `types.ts`, the mockups and feedback routes; MCP `save_design_mockups` (`tweaks`, a warning for a tweak the HTML never reads), `get_design_session`, `http-source.ts` (refuses tweaks for an older app), the watcher; web: new `mockup-tweaks.tsx` and `reference-style.tsx`, `mockup-stage.tsx`, `mockup-feedback.tsx`, `design-mockups.tsx`, `design-session.tsx`, `resource-detail.tsx`; `pivot:design` §7 and feedback.md; SPEC §1 row 49, §12 and §15; DESIGN.md (Style sheet, Mockup tweaks, Tweak notes).
- Checks run and results: `pnpm check` passes (core 395, mcp-tools 410, cli 22, extension 12). New `mockup-tweaks.test.ts` (5) and `design-feedback.test.ts` "tweaks" (2); `write-tools`, `feedback-tools`, `wait-for-decision` and `skills` tests extended.
- Manual verification (scratch PIVOT, port 4400, real clicks and keys): a round saved with five tweaks; End and arrow keys, typed values (Enter, Tab, Esc), an out-of-range value going back, a colour by hex, reset and Reset all keeping focus in the section, the Tweaked chip and the line above Approve; Send to Claude stored `--card-radius 14px → 20px` and `--accent #ff6a13 → #7c5cff` with the text; the session page's link and History. The Style sheet on the captured linear.app at 1440 and 390, Copy style's text, icon and announcement. No sideways scroll at 390.
- Bugs found while verifying, fixed: the Tweaks and Feedback sections shared a React key, so each change added another Tweaks section; the page sent values with their unit (`28px`) where the API takes a number (409); focus fell to the page after a reset; "Reset all" sat inside the heading; Copy style, Retake and Reset all were small on phones.
- QA: impeccable's detector (40 advisory 13px findings, 35 already there, the rest the drawer's documented row size); the impeccable audit through `pivot:specialist` (16/20), whose findings were fixed: the bar takes the pointer itself (a press anywhere sets the value, a touch waits for its first move), the caveat is read with Approve, focus stays in the section after a tweak note is removed, tweaks are written into the document before it paints, a hex without `#` is accepted, Reset all is announced each time, the Tweaked chip lost its tint (3.9:1 over a white mockup, now 4.92:1), the colour bar opens the picker, and the value field is as wide as its text. Re-checked in Chromium (mouse and touch). Recorded in PIVOT with `record_design_qa`.
- Unverified: touch on iOS Safari (WebKit isn't installed for Playwright here), a screen reader run, the native colour picker.
- Remaining issues: pins placed while tweaks are on are placed on the tweaked page, but the server's render (crops) shows the stored version; after Send the draft clears, so the page shows the stored values again until the next round. Neither changes what an approval binds.
