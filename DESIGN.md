---
name: PIVOT
description: A personal library of UI references, assets, prompts and skills; Titanium, black and silver, dark or light.
colors:
  canvas: "#080809"
  bar: "#1a1a1b"
  surface: "#141415"
  surface-raised: "#1f1f20"
  selected: "#2f2f2f"
  selected-raised: "#3d3d3e"
  divider: "#2f2f2f"
  edge: "#7a7a7d"
  ink: "#fafafa"
  ink-secondary: "#dfdfe1"
  ink-muted: "#adaeb0"
  ink-subtle: "#97989b"
  inverse: "#fafafa"
  on-inverse: "#080809"
  key: "#dedfe1"
  key-hi: "#f4f4f5"
  key-lo: "#c3c4c7"
  on-key: "#080809"
  accent-text: "#fafafa"
  danger: "#ff8a8f"
  success: "#7fd6a0"
  warning: "#f3c25b"
typography:
  item-title:
    fontFamily: "Geist, sans-serif"
    fontSize: "40px"
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "-0.03em"
  item-title-small:
    fontFamily: "Geist, sans-serif"
    fontSize: "30px"
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "-0.03em"
  page-title:
    fontFamily: "Geist, sans-serif"
    fontSize: "24px"
    fontWeight: 500
    lineHeight: "32px"
    letterSpacing: "-0.025em"
  heading:
    fontFamily: "Geist, sans-serif"
    fontSize: "20px"
    fontWeight: 500
    lineHeight: "28px"
    letterSpacing: "-0.015em"
  section:
    fontFamily: "Geist, sans-serif"
    fontSize: "18px"
    fontWeight: 500
    lineHeight: "24px"
  subsection:
    fontFamily: "Geist, sans-serif"
    fontSize: "16px"
    fontWeight: 500
    lineHeight: "24px"
  body:
    fontFamily: "Geist, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Geist, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: "20px"
  small:
    fontFamily: "Geist, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "20px"
  mono:
    fontFamily: "Geist Mono, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  sm: "6px"
  md: "10px"
  card: "14px"
  frame: "16px"
  dock: "20px"
  bar: "28px"
  pill: "9999px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-5: "20px"
  space-7: "28px"
  space-8: "32px"
  space-10: "40px"
components:
  button-primary:
    backgroundColor: "{colors.key}"
    textColor: "{colors.on-key}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "36px"
  button-secondary:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "36px"
  button-secondary-hover:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.ink}"
  button-ghost:
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "36px"
  button-ghost-hover:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.ink}"
  button-destructive:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.danger}"
    rounded: "{rounded.pill}"
    height: "36px"
  tab-idle:
    textColor: "{colors.ink-secondary}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "36px"
  tab-current:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "36px"
  chip-idle:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "32px"
  chip-pressed:
    backgroundColor: "{colors.inverse}"
    textColor: "{colors.on-inverse}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "32px"
  search-field:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.pill}"
    padding: "0 8px 0 14px"
    height: "40px"
    width: "440px"
  input:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.pill}"
    padding: "4px 16px"
    height: "36px"
  card-frame:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.frame}"
  menu:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
  dialog:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "20px"
  selection-bar:
    backgroundColor: "{colors.surface-raised}"
    rounded: "{rounded.bar}"
    padding: "6px 6px 6px 16px"
---

# Design System: PIVOT

Tokens are CSS variables in `apps/web/src/app/globals.css` (`:root` for dark, `html.light` for light), exposed to Tailwind as `bg-surface`, `text-ink-subtle`, `outline-accent-text`…; the extension (`apps/extension/src/styles.css`) declares the same values. The shadcn/ui variables (`--background`, `--card`, `--primary`…) are mapped onto these tokens; prefer the design-system names in new code. Extended tokens (shadows, motion, breakpoints, component snippets) live in `.impeccable/design.json`.

The landing page (`apps/site`) still wears the earlier Slate & Mint look until its own redesign; its rules are in its section below and don't apply to the app.

## Overview

**Creative North Star: "Titanium"** (design session `1b793901`, round 7 version 1 "Two modes", approved 2026-12-29; it replaces "Slate & Mint")

Machined metal on black. The interface is black and silver only, so the one source of colour on screen is the work that was saved. Hierarchy comes from brightness: near-black surfaces step up to graphite, words run from silver to white, and the single primary action is a lit silver key. Every raised part is metal: the key is polished, buttons and panels are satin, the header and the page are brushed, and a picture sits in a thin titanium bezel. One light falls on all of it and follows the cursor. Nothing is frosted or tinted.

The app has two modes, and the header says which one you are in: **Library** (what was collected) and **Sessions** (what is being designed). Everything below the header is pictures, each with its name under it.

**Dark and light.** PIVOT follows the system setting (`prefers-color-scheme`) until the owner picks a mode with the light/dark key in the top bar; the pick is remembered (next-themes, `localStorage` key `pivot-mode`) and set before the first paint, so the page never flashes the other mode. Dark is the reference: the light values below are its pair, token for token. The extension follows the system setting only.

**Key Characteristics:**

- Black canvas with neutral graphite steps (dark); white canvas with neutral grey steps and a near-black key (light).
- One silver key per screen; everything else is a quiet graphite pill or bare words.
- Equal cards that stay about 290 to 400px wide, so a wide window shows more of them; names always shown.
- Gradients only draw metal and light, in black, silver and white. No glass, no coloured glow.
- A selected thing is filled. It never has a line down one of its edges, in any colour.
- Geist at 400 and 500 only.

## Colors

Neutral from end to end, taken from the Titanium brand kit, plus three status hues. Each token is listed with its dark value, then its light value.

### Primary

- **Key** (key, key-hi, key-lo; dark `#d2d3d6` with `#dcdddf` to `#c4c5c8`, light `#303033` with `#3a3a3d` to `#252527`): the face of the one primary action per screen (Add, Save, Approve, Create). Its utility is `bg-key`: an almost plain metal face with a round reflection and a thin rim, and light always leaking from behind it (`--leak`); on hover more light comes out, and pressed it sinks and shuts the light in. The label is on-key (`#080809` / `#fafafa`).
- **Signal** (accent-text; the same as ink in both modes): the focus ring, the outline of a selected card and the text caret. Links are ink with an underline (`text-link`), never a colour.

### Neutral

| Token                | Dark                  | Light                 | Use                                                                                                |
| -------------------- | --------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| canvas               | `#080809`             | `#ffffff`             | The page behind everything. Also the label colour on inverse fills.                                |
| bar                  | `#1a1a1b`             | `#dbdbde`             | The header.                                                                                        |
| surface              | `#141415`             | `#f4f4f5`             | Picture frames, panels on the page, idle chips, the track behind a segmented switch, dialogs.      |
| surface-raised       | `#1f1f20`             | `#e9e9eb`             | Secondary buttons, the search field, inputs, menus and other floating panels.                      |
| selected             | `#2f2f2f`             | `#dfdfe1`             | The current tab, the picked option of a switch, a hovered control, a selected row.                 |
| selected-raised      | `#3d3d3e`             | `#d2d2d5`             | Hover of a control that already sits on `selected`, or on a menu.                                  |
| divider              | `#2f2f2f`             | `#dfdfe1`             | The hairline above folds, dialog footers, table rows, the scrollbar thumb.                         |
| edge                 | `#7a7a7d`             | `#7a7a7d`             | The ring of an empty checkbox, dashed drop targets, outline chips (at least 3:1 on every surface). |
| ink                  | `#fafafa`             | `#080809`             | Titles, names, the current item, field text.                                                       |
| ink-secondary        | `#dfdfe1`             | `#2f2f2f`             | Idle tabs and chips, ghost buttons, running text beside a title.                                   |
| ink-muted            | `#adaeb0`             | `#545454`             | Helper text, hosts, counts, placeholders, icons.                                                   |
| ink-subtle           | `#97989b`             | `#5c5c5e`             | Timestamps and the quietest labels. Not on `selected-raised`; menus turn it into ink-muted.        |
| inverse / on-inverse | `#fafafa` / `#080809` | `#080809` / `#fafafa` | A pressed filter chip, a count badge, a ticked checkbox, numbered pins.                            |

### Status

- **danger** (`#ff8a8f` / `#a82a35`), **success** (`#7fd6a0` / `#17663f`), **warning** (`#f3c25b` / `#775000`): destructive labels and errors, saved and approved marks, duplicate and unsaved notices. They are the only hues in the interface and always come with a word or an icon.

### Named Rules

**The One Key Rule.** At most one silver key per screen: the thing this screen is for. The header's Add gives way on a screen that has its own (a session waiting for approval, an item's Copy). An inverse fill is a state (pressed, ticked, counted), not a second key.

**The Colour Belongs to the Work Rule.** No hue outside status. A colour on screen comes from a screenshot, a mockup, a palette swatch or a site's icon.

**The Filled Selection Rule.** Selected, current and active are shown by a fill (`selected`, or `inverse` for a pressed chip) or by an outline all the way round. Never by a line on one side, a coloured or a neutral one.

**The 4.5 Floor Rule.** Every ink reads at least 4.5:1 on canvas, surface, surface-raised and selected, in both modes; on selected-raised use ink-muted or stronger. Check any new colour against all of them before adding it.

**The Pair Rule.** A colour is a token pair, never a literal: a dark value in `:root` and a light one in `html.light`. A hard-coded colour in a component is a bug unless it belongs to the saved work or is drawn over a page PIVOT doesn't own (pins on a mockup, the extension's picker).

## Typography

**Display and body font:** Geist (via `next/font`, `--font-sans`)
**Mono font:** Geist Mono (`--font-mono`) for code, prompts, file names, ids and key hints

**Character:** One neutral grotesque. The pictures are the loud part, so titles stay small: a list's name is already in the tabs, and only an item's own page sets its name large.

### Hierarchy

- **Item title** (500, 40px from `xl`, 30px below, 1.1, -0.03em): the name on an item's page. The only large type in the app.
- **Page title** (500, 24px, -0.025em): Settings, Capture queue, a collection, Trash, Inbox. The Library and Sessions keep theirs for screen readers, because the tabs already say it.
- **Heading** (500, 20px, -0.015em): a design session's title, dialog titles, source and pack groups, the quote on a note card.
- **Section** (500, 18px): settings sections, "More like this", empty states. **Subsection** (500, 16px): a project's name above its sessions.
- **Body** (400, 15px, 1.5): set on `body`; descriptions, fields, Markdown, list row names.
- **Label** (14px, 500 for buttons, the current tab and card names; 400 for idle tabs, chips and hosts).
- **Small** (400, 13px): counts, folds' summaries, status notes, `sm` buttons.
- **Mono** (400, 12–13px, 1.6): code, file names, ids. 12px is also the floor for badges and the phone dock's labels.

The extension popup runs at a 13px body with the same families.

### Named Rules

**The Two Weights Rule.** Weights are 400 and 500 only. No 600+ anywhere.

**The 16px Root Rule.** The root stays at the browser's 16px. Never set `font-size` on `html`: every rem-based size is measured from it; body text is raised to 15px on `body` instead. Never go below 12px.

## Layout

- **Full width, small margins.** Pages use the whole window: 16px at the sides on phones, 20px from `md`, 28px from `lg`. There is no app sidebar.
- **The cards** (`CARDS` in `components/resource-card.tsx`): saved items, sources, skills and similar items. Equal columns, 20px apart both ways: one on a phone, two from 640px, three from 1024px, four from 1280px. Four is the most (the owner, 2026-12-30: five looked too small), so a wider window shows larger cards.
- **The wall** (`WALL`): design sessions, whose picture is a mockup worth reading. Three equal columns from `lg`, two from `sm`, one below; 20px between columns, 32px between rows.
- **Header:** three islands with no bar behind them, each 52px high. From `lg` they share one row, 12px from the top and 20px from the sides (64px in all), and stay there. Below `lg` search takes a second row (124px in all), the islands scroll away with the page and the places move to the dock at the bottom. Below 380px Add is only its plus. The header writes its own height to `--topbar-h`; scroll targets use `scroll-margin-top` from it.
- **Under the header, one line of controls:** the Library's tabs on the left; Order, view and Tags on the right. Sessions has its projects as tabs there. Tabs scroll sideways inside their own row on phones; the page never does.
- **Item page:** the words on the left (a quarter, at least 240px), the picture on the right (three quarters) from `lg`; stacked below it. The facts and folds follow under the picture.
- **Empty and no-match states** (centred, 96px of canvas above): an empty type page says "Nothing in <page> yet" with the paste hint; a search or filter with no results says "Nothing matches “<search>”" (or "these filters") and offers a secondary **Clear filters** pill.

## Elevation & Depth

Depth on the page is tonal: canvas, surface, surface-raised, selected. On top of its tone every raised part has a metal finish (below). Only the header's islands and the key cast a shadow on the page. What floats above it has both a lighter face and a shadow:

- **Menus, popovers, selects, the phone dock, the selection bar, toasts** (`.overlay-panel`): surface-raised with the lit edge and the overlay shadow. Inside, ink-subtle becomes ink-muted and secondary buttons step up to `selected`.
- **Dialogs and the command palette** (`.dialog-panel`): surface with the same edge and shadow, over a black scrim.
- **Lit edge** (`lit`): a 1px highlight along the top and a faint rim all round, as on a machined part. On floating panels and on the track of a segmented switch.
- **Bezel** (`pic-edge`): a 2px titanium frame drawn over the rim of a picture that has no tile of its own (a session's, a list row's, the item page's). It gives a black screenshot a shape on a black page and glints where the light passes. It is part of the frame, not a border around a card.

**The header is three islands** (`island`; picked by the owner 2026-12-30 out of six headers): the wordmark with the modes, search, and the actions. The first and the last are brushed metal (`bar-metal`; `bar`: #1a1a1b dark, #dbdbde light); search is canvas, like the mode switch, because it is something you type into. Each has a rim, a lit top edge and a soft shadow (`shadow-bar`). They are solid, so the words on them stay readable over any picture. The space between them belongs to the page: pictures show through it and clicks go through it.

### Metal

Asked for by the owner 2026-12-30, after the kit's titanium wordmark and [Dark Mode Toggle](https://dribbble.com/shots/25202646-Dark-Mode-Toggle) by Voicu Apostol. Every finish keeps the part's own colour token and adds light as a background image, so hover colours still work.

| Finish       | Utility                      | On                                                                                                                                                                                              |
| ------------ | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backlit      | `bg-key`                     | The one primary action.                                                                                                                                                                         |
| Satin        | `satin`                      | Secondary buttons, chips, the fill that marks where you are. A chip that is pressed is solid `inverse`, without it.                                                                             |
| Plate        | `plate`                      | Panels on the page. Inside, ink-subtle becomes ink-muted.                                                                                                                                       |
| Silver plate | `plate plate-silver`         | A library card. In light mode it is #d9d9dd with a quieter sheen, like the header's islands, so it stands apart from the near-white page (the owner, 2026-12-30). In dark mode it is the plate. |
| Brushed      | `bar-metal`, `.metal-ground` | The header's islands and the page, with a fine horizontal grain (`--grain`).                                                                                                                    |
| Bezel        | `pic-edge`                   | Every picture without a tile.                                                                                                                                                                   |
| Edge         | `edge-light`                 | Added to a satin or plate part: its 1px rim catches the light.                                                                                                                                  |

**The backlight.** "Backlit" was picked by the owner on 2026-12-30 out of six button finishes. Light leaks out from behind a button on two opposite corners: strongly behind the primary one (`--leak`, and `--leak-more` on hover), faintly behind satin ones (`--leak-soft`). A pressed or disabled button has none. Two halves that make one button sit in a `split-button`, which carries the light for both, so it never breaks at the seam.

**The reflection** on a key or satin face (`--key-sheen`, `--satin`) is a conic gradient round the middle of the button, as on turned metal: crisp on one ray, up and to the right, and melting away round the rest. Never a straight split across the face; that reads as two colours.

**The light** (`components/metal-light.tsx`, mounted once in `app-shell.tsx`) writes its place and strength (`--mx`, `--my`, `--glint`) on the parts within 260px of the cursor, and moves a faint pool, 240px in radius, over the page (560px until 2026-12-30: the owner found it too wide). On a card or a panel the light has the same radius. A new finish has to be added to its `METAL` list.

### Named Rules

**The Solid Rule.** Nothing is translucent or blurred. A picture is never tinted and the light never falls on it, only on its bezel; nothing covers it except its own controls while it is hovered or focused.

**The Quiet Face Rule.** The light may never cost a word its contrast: a face gets a little of it, an edge gets most. Check 4.5:1 with the light at its brightest over the lightest part of the face.

## Shapes

Controls are pills. Pictures and panels on the page have 16px corners; floating panels and dialogs 14px; option rows, fields inside a panel and thumbnails 10px; tiny parts 6px. The phone dock is 20px and the selection bar 28px. Round buttons are the icon variants of the pill.

## Motion

Approved with "Two modes" (session `1b793901`). A move takes a thing from where it was to where it lands, and never blocks a click. Tokens in `globals.css`: `--ease-arrive` `cubic-bezier(0.22, 1, 0.36, 1)`, `--ease-move` `cubic-bezier(0.65, 0, 0.35, 1)`, `--t-fast` 120ms, `--t-base` 180ms, `--t-slow` 260ms, `--t-travel` 340ms.

- **M1 PIVOT at work:** the mark is the app's only loading icon, with one motion at every size, from 14px in a button to 56px while a page is captured (the owner's choice, updated 2026-12-30): `PivotMark busy`, and `Working` for buttons, toasts and lines of text.
  - The three blades slide apart, go once all the way round, fast and then slower, lock into the logo again and rest (2s, `ease`). The dot stands still and is the axle, and the open ring has it in its middle, so no blade ever comes closer to it than in the logo. Always a whole turn: the blades aren't the same shape, and at a third of one they would lie over the dot.
  - With reduced motion nothing moves: light goes round from blade to blade (1.8s). The extension has the same icon (`Working` in its `ui.tsx`).
  - Never a spinning arc or another spinner. Never under 14px. On a key or a toast the blades change to the version that stands out there.
- **M2 a picture opens** (`usePictureArrival`, `components/picture-motion.ts`): pressing a card carries its picture to the item page's stage while the words fade in (340ms). Skipped when the page took too long to arrive.
- **M3 Tags** (`usePush`, `components/library-motion.ts`): opening Tags pushes the wall down; closing lets it back up.
- **M4 the wall closes up** (`useFilterFlip`, `useViewMorph`): on a filter, an order or a view, leaving cards fade, staying cards glide to their new places and new ones arrive; between grid and list each picture travels into its place.
- **M5 widths** (`useWidthTravel`; CSS on a session's versions): between Desktop, Tablet and Phone the frame narrows or widens in 340ms.
- **M6 light and dark** (`components/mode-switch.tsx`, View Transitions; asked for by the owner 2026-12-29): going light, light spreads in a circle from the light/dark key over the page; going dark, it closes back into the switch (520ms, `--t-light`, `--ease-move`), while the key sinks and its moon lights up, or rises and lets the light out. A press during it ends it and goes through. Following the system setting, and browsers without View Transitions, switch at once.
- **M7 the light** (`components/metal-light.tsx`; asked for by the owner 2026-12-30): the light on the metal follows the cursor with a little weight, comes on where the cursor is and fades out when it leaves the window. It only runs while it moves, and only with a mouse.
- **Where you are** (`useMarker`, `components/nav-motion.ts`): the fill behind the current mode, dock cell or width slides to the new one (260ms).
- **Controls:** colour changes take 120ms, a pressed button scales to 0.97 and the key loses its side and sinks, a pressed card scales to 0.988.
- **Reduced motion:** nothing travels, turns or scales, and the metal keeps its still finish. Lists, the item page and light/dark crossfade; everything else switches at once.

## Components

Paths are under `apps/web/src/` unless written out.

### Buttons — `components/ui/button.tsx`

- **Primary (`default`):** the silver key (`bg-key`). One per screen.
- **Secondary (`secondary`, `outline`):** surface-raised with an ink label; hover and open state `selected` (`selected-raised` on a menu or panel). There are no outline-only buttons.
- **Ghost:** no fill, ink-secondary; hover `selected` with ink.
- **Destructive:** the secondary pill with a danger label, always with an explicit verb ("Delete forever").
- **Link:** ink, underlined.
- **Sizes:** `lg` 40px, `default` 36px, `sm` 32px with a 13px label, `xs` 24px; `icon*` variants are round at the same heights. Controls people press on a phone or tablet grow to 44px.
- **Focus:** 2px accent-text outline, 3px offset (on every interactive element). In classes, `outline-none` beside `focus-visible:outline-2` also needs `focus-visible:outline-solid`, or Tailwind 4 draws nothing (`apps/extension/test/focus-rings.test.ts` checks it). Disabled: 40% opacity, no pointer.

### Segmented switch

A `surface` track (pill, 2–3px padding) with the options inside; the picked one sits on `selected` in ink, 500. Used for Library / Sessions, a session's projects, Desktop / Tablet / Phone, grid / list. A segmented switch picks one; a **chip** (32px, `surface`; pressed: `inverse`) can be combined with others.

### Icons

Lucide stroke icons at 16px, coloured ink-muted or the label colour inside a button. Icons sit beside a word; icon-only buttons carry an `aria-label`.

### Brand mark — `components/brand.tsx` (`PivotMark`, `PivotWordmark`), `docs/brand/`

From the owner's Titanium kit (2026-12-29). The mark is the **O** of the wordmark: three identical blades around a centre, so it can turn. The drawings are the kit's own paths; never redraw or retype them.

- **Wordmark** (`PivotWordmark`): PIVOT in the kit's letterforms, one colour (`currentColor`): ink on canvas.
- **Mark** (`PivotMark`): the O alone. `busy` moves it while PIVOT works (M1).
- **In the header:** the wordmark at 24px high inside the home link (`aria-label="PIVOT home"`).
- **App icon** (`docs/brand/pivot-app-icon.svg`, copied to `apps/web/src/app/icon.svg`): the silver mark on a black tile. The extension's toolbar PNGs are rendered from it (`pnpm --filter extension icons`).
- **Files:** `pivot-mark.svg` and `pivot-wordmark.svg` are white for dark pages, the `-black` ones for light pages, `pivot-hero.svg` (1280 × 640) is the repo's picture.

### Header — `components/top-bar.tsx` (`TopBar`), `components/nav-motion.ts`

- **Left:** the wordmark, then the two modes **Library** and **Sessions** as a segmented switch (34px options, icon and word). Sessions carries an inverse badge with the number of sessions waiting for the owner.
- **Middle:** the search island, up to 440px: "Search everything" and a `/` key hint (not on touch). It opens the command palette, and shows the current search while the library is narrowed by one.
- **Right:** the light/dark key (`mode-key`, 48 × 28px in a larger press area: in light mode it stands up and light leaks from under it; in dark mode it has sunk and its moon glows), Inbox (only while something waits, with an inverse count), ⋯ (Inbox, collections and "New collection…", Settings, Trash), then **Add**, the split silver key: "Add", and a chevron half with every way to add. On a screen with its own primary action Add is not shown there; it stays in ⋯ and on ⌘V.
- **Phone and tablet dock** (below `lg`): a floating panel 12px above the bottom edge with Library, My designs, Sources and Sessions: a 20px icon over a 12px label, cells at least 48px tall. While cards are selected the selection bar takes its place.
- **Skip link:** "Skip to content", an inverse pill that drops into view at the top left on focus.

### Library — `components/library-view.tsx`, `library-tabs.tsx`, `tags-panel.tsx`, `library-motion.ts`

- **Tabs:** Everything, References, Components, More (the other types, and Knowledge and Skills while Settings › Other resource types is on; it takes the open one's name), My designs, Sources. 36px pills of words (44px below `lg`); the current one on `selected`. Order and view carry over between tabs. Below `lg` My designs and Sources are in the dock.
- **Controls:** the order (Recently edited, Newest first, Oldest first, Title A–Z), the grid / list switch, and **Tags** with the number of picked values. Active filters show as inverse chips with × in front of them.
- **Tags panel:** folds open above the wall: Collections, then Page type, Style, Domain, Pattern, Technology and Tags, each a labelled row of chips with their count, twelve at most, then "n more" with a search. With a filter on, a last row says "3 of 24" and **Clear filters**.
- **Pages with a title** (a collection, Trash, Inbox): the page title with the count beside it in ink-muted, an optional note, the actions on the right with anything destructive inside ⋯, a way back to the Library above a collection's name, then the same controls (with a Type select, since there are no tabs).
- **Hybrid search and scope:** see Hybrid search.

### Resource card — `components/resource-card.tsx`

PIVOT's own card from before Titanium, asked back by the owner on 2026-12-30 because three wide pictures a row were slow to scan. The frosted tile is now a metal one.

- **Tile** (`TILE`): `plate` with `edge-light`, 18px corners, 8px around the picture.
- **Frame** (`FRAME`): 8:5, 11px corners, canvas behind it, no bezel (the tile is its frame); the top of the page shows. Hover brightens the picture by 8%; nothing lifts or zooms.
- **Caption:** one 28px line inside the tile: the site's icon on a 20px square (its first letter when the site has none, the type's icon when there is no site), the name in 14px medium ink, and at the end where it is from in 13px ink-muted. Always shown.
- **On hover or focus:** a checkbox at the picture's top left (28px, `edge` ring), the first facet on a solid chip at its top right ("Domain SaaS"), and Open source and Copy (28px) in place of where it is from. On touch the name's line stays as it is; both actions are on the item's page.
- **Selected:** a 2px ink outline, 3px off, all the way round; its checkbox is inverse with a tick.
- **A long page scrolls** inside the frame on hover or keyboard focus, at about one frame-height per second (1.5–30s), and glides back on leave. Reduced motion keeps it still.
- **Being captured:** the mark at work in the frame with "Capturing…". Failed: an image-off icon.
- **Text types:** the frame holds a 17px quote (four lines), or the first lines in mono for code, with the type's icon under it.
- **A component** shows 21st's preview by its link; a rejected one says "Rejected" in danger at the bottom left.
- **A source without a picture** shows its site's icon over its name (20px).

### List row — `components/resource-card.tsx` (`ResourceRow`)

At least 64px tall, 16px corners; hover `surface`, selected `selected`. Columns share the room: a 64 × 40 picture, the name in 15px medium ink, where it is from, its tags and, at the row's end, the date in 13px ink-muted. The actions and the checkbox take the date's place on hover.

### Item page — `components/resource-detail.tsx`, `components/fold.tsx`

- **Words, on the left** (then Tags, one row whatever their kind with one **Add tag**, and Notes, both open): back to the list it was opened from, with ← and → to the item before and after in that list (`lib/last-list.ts`); the title, an editable field that wraps; what it is ("Landing page, dark") and when it was saved; the actions; and, when more than one width was captured, the Desktop / Tablet / Phone switch.
- **Actions:** a type with a page to open: **Open page** and **Copy link**; a component or a saved design: the **Copy code** split button; the rest: **Copy** and **Copy for Claude**. The first copy action is the page's silver key. Everything else is in one ⋯ menu, each item with words: the other copies, the original page, Export (while Other resource types is on), Change type, then **Move to trash** in danger. Trashing goes back to the list with **Undo**.
- **Saving** is quiet: "Saving…" and "Saved" go to a screen-reader live region; only "Not saved" is drawn, in danger with a triangle.
- **Picture, on the right:** the gallery (below), the component or design stage, or the content editor.
- **Under it:** what the page is made of, always open: colours, type, collections, notes. Then folds with a hairline over them: its links, the full style sheet, the type's own parts, and **Technical details** (type, dates, files, ids), closed.
- **More like this:** one row of cards that share its facets, up to four.
- **Fold** (`Fold`): a native `<details>`, so several can be open and find-in-page reaches closed text. A 44px summary: the name in 14px medium ink, what it holds in 13px ink-muted, a chevron.

### Screenshot gallery — `components/asset-gallery.tsx`

- **Stage:** the picture in a 16px frame; pressing it opens it at full size. A tablet or phone shot stands at its own width in the middle.
- **Stage controls** (top right, on hover or focus; always on touch): **View at full size** and **More screenshot actions**: Annotate, Replace, Retake, Retake once with…, Record motion, File details, Compare Original and Latest, Capture history. A panel opened from it is a `surface` panel under the stage with its name and ×.
- **Files:** one row of 40px thumbnails (44px on phones) with the cover starred and an add tile. The chosen one has a 2px ink outline.
- **Full-size viewer:** a sheet as wide as the capture that scrolls from top to bottom, with a bar for the file's name, **Original file** and ×.
- **Capturing:** the mark at work and "Capturing screenshots…" with **Cancel**. A failure is a danger line with **Upload one** and **Retry**; a partial or doubtful capture is an ink-muted note with **Retake**.
- **Annotating:** boxes and pins are ink outlines and inverse number badges over the full picture; markers are focusable and move with the arrow keys; the notes are a numbered list under it.
- **Motion table** (`components/motion-table.tsx`): a closed "Motion table (n)" under the files; each item with its trigger, element, source (exact, measured, seen) and timing, and its filmstrip.
- **Compact gallery** (text types): 56px thumbnails, and the selected file's row open under them.

### Style sheet — `components/reference-style.tsx`

What the captured page really uses, in the page's own colours and type: a card per font role with a specimen, the colours as swatches with their hex and role, the type scale drawn at its sizes, radii, surfaces and section padding. **Copy style** copies it as text. A specimen in a family that isn't installed falls back to Geist and says so. Not read yet: "Retake the screenshot to read its style." with **Retake screenshot**.

### Component page — `components/component-detail.tsx` (added 2026-11-23, design session `118304e2`, version 3 "Today's layout, component stage"; updated 2026-11-25, design session `e5dc7a11`, version 3 "Inspector + quiet session")

A component saved with its code (type `component`) uses the item page's words and folds; its picture side changes:

- **Header** (updated 2026-12-28): one split button, `components/copy-menu.tsx`, on `bg-inverse` (never the accent: Add stays the primary): **Copy code** (the main file) and, behind a 36px chevron, a 19rem menu where each item has an icon, a label and a 12px ink-muted line: **Copy for agent**, **Copy demo**, **Copy all files**, a separator, **Copy install command** with the command in mono. On phones it fills the row at 44px. **Open on 21st.dev** is in More actions. Nothing sits under the title: the author and licence are in About, the review in its own row.
- **Review chip** (on the card): 24px, ink at 8%, icon and word, never colour alone: Review: clean (success, shield-check), Concerns accepted (warning, triangle), Rejected (danger, x-circle), Not reviewed (ink-muted, shield-question), Review again (warning, a review of older code).
- **Main column:** Preview / Code / Install as the app's pill tabs (radix, arrow keys; full width below `sm`; the tab, file and line are in the URL, `?tab=code&file=…&line=…`, `?tab=install`).
  - **Preview:** a solid surface stage (12px inset, 14px radius) holding 21st's preview image by its link (`referrerPolicy="no-referrer"`, never copied) in a screen-shaped frame (updated 2026-11-25: `STAGE` in `code-stage.tsx`, 16:10 from `sm` up, 4:5 on phones, at most 75vh), `object-contain` on canvas so the whole image shows at its own proportions; the video likewise. PIVOT's own live preview keeps the component in the middle of that frame, both ways (updated 2026-12-27); a full-width section keeps the frame's width, and one bigger than the frame starts at its top left and scrolls. The empty and failed boxes keep `min(46vh, 420px)`. **Tools** (updated 2026-12-28, the owner's approval): they sit in the tabs' row, on the right, and wrap under the tabs on phones; nothing covers the preview (`StageTabs`, `StageTools` in `code-stage.tsx`). With a live preview: the **Desktop / Tablet / Phone** radio pills (`preview-widths.tsx`, shared with mockups; hidden on phones; arrow keys move them), **Reload** (icon), **Full screen**, and **More preview actions** (⋯) with Rebuild preview, Play recording, Show 21st's preview or Show screenshots. Tablet (834px) and Phone (390px) stand in the middle of the stage with 20px corners and a hairline of ink at 12%. Without one: secondary sm pills **Build preview** and **Play video** (toggles to Show image; muted, controls, no autoplay under reduced motion). The stage no longer repeats **Open on 21st.dev**: it is in More actions. Under it, 12px ink-subtle: "Preview from 21st.dev, shown by its link. Build preview makes PIVOT's own live one." **Build preview** (secondary xs pill with a hammer icon; **Rebuild preview** once one exists; hidden for a rejected component): pressed (or after a save that brought new code, updated 2026-11-28), it shows a spinner and "Building…" and the line under the stage reads "Building the preview on this machine: installing its npm packages from registry.npmjs.org with install scripts off, then bundling it…", with "on GitHub Actions" in place of "on this machine" when the build runs in the cloud (ink-muted, `role="status"`). **A failed build** is one surface line (10px radius): an x-circle and "The preview build failed:" in danger 500, then a one-line summary in ink-secondary ("2 imports couldn't be found. A file it imports may not be saved.", or the error's first line) and a ghost **Show details** that reveals the raw bundler output in mono ink-muted. **Live preview** (once PIVOT has built one): the same stage holds a borderless frame on canvas from the preview origin, "Loading the preview…" (ink-muted, centred, `role="status"`) until it loads; the tools above appear (21st's image view gets **Show live preview**), and the note reads "PIVOT's live preview, running on its own origin with no network." (plus "Built from earlier code." when stale). **Recording mode** (added 2026-11-28, after a cloud build that recorded): the ⋯ menu gains **Play recording** (play icon). It swaps the frame for PIVOT's video in the same `STAGE` box (`object-contain` on canvas, muted, loop, controls, `playsInline`, no autoplay under reduced motion, the desktop screenshot as poster), with the pills **Show live preview** (eye icon) and **Phone** (smartphone icon; it toggles to **Play recording**). Phone shows the 390 px screenshot centred at `max-w-[390px]` in the same box, which scrolls (`role="region"`, focusable), as My designs shows a mobile shot. The note reads "PIVOT's recording, made on GitHub Actions with no network." A build whose recording failed adds a 12px ink-subtle line under the notes, cut to two lines: "No recording this time: <reason>". **Card cover:** after a recorded build, library cards and rows show PIVOT's desktop screenshot (the asset thumbnail) instead of 21st's image by link, unless the owner chose a cover. No preview: the same box with "No preview saved" (or "Preview couldn't load"), **Show code** and **Open on 21st.dev**: the empty states keep it, as the way forward.
  - **Code:** on a surface panel, the files as tabs (pill, surface-raised; file icon, name, its role "Component / Demo / Support"; component first). Under them the path and line count in mono ink-muted with **Copy file** (secondary xs; check and "Copied" for 1.5 s, announced politely; a blocked clipboard selects the text). The code is a canvas block, 12.5px mono at 1.7, line numbers in ink-subtle that screen readers skip and selection leaves out, wide lines scroll inside the block. Emphasis, not a highlighter: keywords ink 500, strings ink-muted, comments ink-subtle italic. Files over 40 lines show the first 40 and **Show all N lines**. A flag's line opens here, highlighted on surface-raised.
  - **Install** (the third tab): a surface panel: the command in mono on surface-raised with **Copy command**. Its `?api_key=$API_KEY_21ST` shows as a short `?api_key=…` chip (6px radius, ink on surface, not selectable; the full text stays for screen readers and in its tooltip, so a selection copies exactly what Copy command copies). Under it a 12px ink-subtle helper: "The copied command holds `$API_KEY_21ST`: replace it with your 21st API key, or skip the install and copy the files…" (the placeholder as a 6px mono chip on surface-raised). Then dependency chips (`npm clsx ^2.1.1` with the range in mono ink-muted, `registry button`). (added 2026-12-24) Last, when 21st gave one, **21st’s prompt**: a surface-raised panel headed in 12px medium ink-secondary with **Copy prompt** on the right, the text under it in 12.5px mono ink-secondary, wrapped, scrolling past 320px.
  - A **rejected** component shows a danger note under the tabs (x-circle, "Rejected on <date>: don't build it", the reason and flag count).
- **Folds** (after Links; see Item page):
  1. **Review** (summary: the verdict's icon and short word in its colour, then "· 3 flags" in warning): the verdict box on surface-raised (icon, the state in its colour at 500, then the date and notes in ink-secondary; the owner's words quoted in ink). Notes longer than a few lines are clamped to four with an accent-text ghost **Show all** (**Show less** when open). Then "PIVOT's scan · N flags" (or "found nothing") and the flags as surface-raised rows: a kind chip, what was found in ink, then `file:line` as an accent-text button that opens the Code tab there and the excerpt in mono ink-muted. Then "Hosts named in the code".
  2. **Used in** (summary: "Not used yet", "1 place", "3 places"): one surface-raised row (10px radius) per session or project, newest first: the session as a link with "picked as #N", and under it in 12px ink-subtle "Built in <project>" or "Fetched, not built" and the date; "Not used yet." when empty.
  - About holds Original, Author and Licence; Technical details holds the code-file count, the 21st id and the Fetched date.
  3. **Preview check** (added 2026-12-09, design session `877495cf`, version 3 "Inspector row, dialog"): only when the current build's check found something. A warning row after PIVOT's scan row, the same shape (surface, 14px radius, 13px ink-secondary, warning triangle): "May differ from 21st's preview" with the count ("4 signals") on its own line in ink-muted and a ghost **Compare** (44px tall on phones). Compare opens a dialog up to 1120px wide (on phones it fills the screen, no radius): the title "Compare with 21st's preview" (20px, 500) and a round ghost × (44px on phones; on phones this header stays at the top on surface-raised while the sheet scrolls); two figures side by side, stacked on phones, captions above ("21st's preview · from 21st.dev", "PIVOT's build · as checked", 13px ink-secondary with the source in ink-muted), each picture on surface-raised at the check's own proportions, 10px radius, `object-contain`; a missing or broken picture keeps its slot with one line in ink-muted. Then "What PIVOT noticed" (16px, 500) as surface-raised rows (10px radius, 13px ink-secondary, a warning icon per kind: dashed square, bug, type, braces, ban), names as mono chips on surface that wrap whole; then a 12px ink-subtle line (ink-muted): when it was checked, and, when there are pictures, light theme, check size, no network. No score. Hidden while a build runs and after a failed one.
- **Card:** the cover is 21st's preview image by link (the blurred card art too); the meta line reads `21st.dev · @author · MIT`; the review chip leads the chips; a rejected component also carries a canvas badge with "Rejected" at the frame's bottom-left. On the Components list, the top bar keeps **Add** (never "New component": only the agent saves one).
- Motion: the tab panels fade in for 150 ms (`motion-safe`); copy feedback swaps instantly; nothing else moves.

### My design page — `components/my-design-detail.tsx` (added 2026-11-25, My designs Phase 3; updated 2026-11-25, design session `e5dc7a11`, version 3 "Inspector + quiet session")

No layout of its own (the owner's choice: designs are shown the way references and components are). A saved design (type `my_design`) uses the **Component page** above, part for part; the stage, live preview, build-failure line, code viewer and copy button are shared from `components/code-stage.tsx`. What differs:

- **Header:** the same **Copy code** split button; **Download zip** and **Copy notes and pictures** are in More actions (updated 2026-12-28). Nothing sits under the title: the kind and project are in About, the folder and dates in Technical details.
- **Tabs:** Preview / Code / How to use (`?tab=code`, `?tab=usage`).
- **Preview:** the live preview when built (the Component page's tools; a piece, kind component or logo, stands in the middle at its own size), else the saved screenshots on the same stage (updated 2026-11-25): a canvas window of the stage's shape that scrolls (focusable, labelled "Desktop, scrolls"), the desktop shot at its width and a mobile shot at most 390px wide, centred, each at its own proportions. The live preview of a design renders at 1440px and is scaled to the stage when the stage is at least 640px wide. With more than one, a row **under** the stage, so nothing covers the shot: view pills (32px; the shown one inverse, the others secondary on surface-raised, `aria-pressed`): Desktop, Mobile, Shots (screenshots without a viewport), **Video** (play icon) and, last, **Earlier** (added 2026-12-30: screenshots of code since replaced; the stage never opens on them while there are newer ones, and says so under it when there are none), each with its count in mono at 70% when it holds several; and, when the shown view holds several, a ‹ 2 / 4 › stepper on the right (ghost round buttons, the position in 12px mono ink-muted, announced politely). Video is muted with controls and no autoplay under reduced motion. Build preview is offered only when PIVOT can build this design; otherwise the note under the stage says why. Nothing saved: the empty box with **Show code**.
- **Code:** file tabs with their role (Component, Demo, Style, Support), then "Other files, written to these paths on reuse": surface-raised rows, the path as an accent-text download link and the size in ink-subtle.
- **How to use:** two surface panels, each headed in 14px medium ink. **Install:** (added 2026-12-29) for a design that runs by itself, first the new-project command with **Copy command**; then the `npm install name@version …` command with **Copy command**, the install steps as a numbered list, then the dependency chips with exact versions. **Usage:** the usage Markdown, then a folded "Tokens it relies on (n)" (12px ink-muted, a turning chevron) that opens a mono list on surface-raised (name in ink, value in ink-muted).
- **Folds:** About holds Kind, **Alone** (added 2026-12-29: plain words, "Runs by itself", "Should run by itself; not built yet" or "Needs its source project" with a folded **What it lacks** under it in 12px ink-muted), **Built with** (its kit, a link) or, on a kit, **Used by** (its designs, links), Project and Sessions (links); Technical details holds the folder (mono), Saved, Code saved, the file count and PIVOT's scan with the Component page's flag rows. A scan with flags keeps the one-line warning row. No Review or Used in rows.
- **Card:** the first screenshot is the cover (updated 2026-12-30: after its code is replaced, the first new desktop one, unless the owner picked another); the meta line reads `Section · odin-web`; no owner chip (removed 2026-11-25 with the personal or company distinction).

### Links — `components/resource-links.tsx` (updated 2026-11-25, design session `e5dc7a11`, version 3 "Inspector + quiet session")

On the item page, the **Links** fold (summary "2 links · 1 suggested", or "none"), with no heading of its own; "No links yet." in 12px ink-subtle when empty. Each link is a surface-raised row (10px radius): a link icon, the relation in ink-muted ("Part of", "Has section", "Same page as"…), the other reference's title as a link, and for a suggestion "suggested" with a ✓ to accept; a × removes it. After the list a ghost **+ Link** opens a panel with the relation select, a search field and the matching titles. Used elsewhere, the list keeps its own "Links" heading in 12px ink-subtle with "+ Link" on the right.

### Design sessions — `app/design/page.tsx`, `components/design-projects.tsx`, `design-project-bits.tsx`, `design-sort.tsx`, `design-move.tsx`

- **Tabs:** All, each project, Unsorted, as a segmented switch with counts; it scrolls sideways when it is long and keeps the current one in view. On the right, the order.
- **Session card** (`SessionCard`): on the same wall, the latest round's first version drawn live and still at 1440px, scaled into an 8:5 frame; under it the session's title (15px medium), its project or repo and when it last moved (13px ink-muted), then **where it stands** in words with the turned mark: "Waiting for you", "Claude is working", "Done".
- **All** groups the newest sessions by project under 16px headings; **a project** has its repos as chips and a ⋯ menu (Rename, Merge into…, Folders).
- **Merge** says what moves and that it can't be undone in one step; Cancel has focus.
- **Unsorted** is the review of old sessions: PIVOT's suggested groups as `surface` panels, each with **Put in** (a project), its rows as checkboxes and one **Place n in X**; only the first group left has the silver key. A guess from a repo name alone starts unchecked, with a hint in warning.

### Design session — `components/design-session.tsx`, `design-mockups.tsx`, `mockup-frame.tsx`

The versions are the page; everything about them folds away under them.

- **Header line:** back, the title (20px), the round picker ("Round 7" with its menu), then **Comment**, Desktop / Tablet / Phone, full screen, ⋯, and the next move as the silver key: **Approve version 3** while it waits, then "Start building", "Mark done". With no next move, the state in words. On phones the actions go to a second line at 44px.
- **⋯:** Replay, Open alone, Open interactive preview, About motion, Copy session ID, Move to…, then the rarer moves (Back to building, Abandon, Restore, Reopen…).
- **Versions side by side** (`VersionBoards`): every version of the round drawn at its real width and scaled to fit (`MockupFrame`; never up). The chosen one is the large board, the others are narrow boards beside it; pressing one makes it the large one (keys 1–9, ← →). Each has its number and name above it, "Interactive" where it is, and a tick with "Approved" on the approved one. Changing the width narrows the boards (M5).
- **Notices** above the boards, only when they apply: a version chosen in the preview window ("Approve it…", ×), an approval whose version changed (danger), and the DESIGN.md change that comes with the round.
- **Folds, four to a row from `lg`:** Where it stands (the sentence, what happens next, and a field to send notes on the version), Your notes (with the round that answered them), References, Brief, Details (project, dates, session id, the approval and its note), History. Brief, History and the full reference grid take the whole row when open.
- **History** is newest first; each entry is a `surface` row that opens. `#brief-<id>` and `#decision-<id>` open and scroll to theirs.
- **Before any mockup** the proposed references are the page.
- **Approve dialog:** "Approve version 3, “Two modes”?", what happens, an optional note for the build, the DESIGN.md change when there is one, the **Owner passphrase**, then Cancel and **Approve**. With no passphrase set it says how to set one.
- **Reopen** asks first, and is destructive.

### Full-screen design view — `app/r/[id]/view/page.tsx`

A saved design or component at the window's own size, live. One 56px bar on canvas: back, the title, Desktop / Tablet / Phone in the middle, then **Reload** and **Copy code**. Escape goes back, unless a menu is open. On phones the bar keeps back, the title and Reload.

### Full-screen mockup view — `app/design/[id]/mockups/page.tsx`, `components/mockup-stage.tsx`

The mockup is the page: no header, the version fills the window (Tablet and Phone at their width, centred on canvas). Two floating panels (`.overlay-panel`):

- **Quick bar:** a 44px capsule (52px on touch) 16px from the bottom: previous and next, "3/7" in mono with the title, **Comment**, and the drawer's toggle. It can be dragged to the top or folded into a 44px **Dot** whose ring shows the place in the round. While the drawer is open it stays centred in what is left of the page.
- **Drawer:** 360px on the right, 12px in; a bottom sheet of at most 75dvh below 640px. "← Session", ⋯ (Replay, Open alone, Interactive preview, the quick bar's place, About motion) and ×; the title and where the session stands; then Round, Versions (full-width rows, the chosen one on `selected`), View, Tweaks and Feedback under 13px medium ink-muted headings.
- **Footer:** while Exploring, **Comment on this version** above **Approve version 3**, the screen's silver key. Otherwise what is approved, or why approving is closed.
- **Motion:** the drawer slides in 250ms and out in 200ms; versions, widths and Replay switch at once. With reduced motion nothing moves.

### Mockup tweaks — `components/mockup-tweaks.tsx`

In the drawer, for a version that has them: each tweak is a label with its property in mono, and a 34px bar (44px on touch) on canvas that is dragged, pressed or moved with the keys. A changed one gets an ink dot. "Reset all" shows once something changed; the quick bar then carries a "Tweaked" chip, and above Approve a line says the stored version is what gets approved.

### Mockup feedback — `components/mockup-feedback.tsx`

- **Comment mode** works on the live page as it is shown. A floating toolbar at the top switches **Select** (V) and **Pin** (P), says what a press does, and ends with **Done**.
- **Select** outlines the element under the pointer (2px ink with a canvas ring) and names it with its size; **Pin** marks a spot. Markers are 28px ink circles with a number and a canvas ring, so they read on any mockup.
- **Note popover:** what it is on (with up to three ancestors to step out to), a field, "Saved in your draft" and Delete.
- **Feedback section:** This version / Whole round, a field, the notes as rows, then **Send to Claude**, a secondary full-width button: Approve stays the screen's key. Once sent: "Sent · waiting for Claude". Earlier feedback is a fold with its status in words.
- **DESIGN.md box:** "Also updates DESIGN.md", the summary and **View change** (a diff with + and − in the gutter, on success and danger at 12%).
- **The interactive preview window** (`plugin/skills/design/scripts/preview.mjs`) is a page of its own with the same parts; it isn't part of the app and still carries the earlier colours.

### Suggestions — `components/suggestions.tsx`

A surface panel (14px radius) on the Inbox page and at the top of a reference's detail page: a sparkles icon, "3 suggestions from an agent" and an ink-muted note that nothing changes until you accept. Each suggestion is a surface-raised row with a checkbox, what it suggests ("Style: Dark", "Collection: Pricing pages (new)", "Title: …"), the reference it is for (Inbox only), the reason in ink-muted, and ✓ / × icon buttons. With some checked, "Accept n" and "Reject n" appear at the right of the header.

### Backup & restore — `components/backup-section.tsx`

A Settings section: a secondary **Back up the library** pill with the result beside it (counts, then the folder path in mono as a link that shows it in Finder). Under a divider: "Restore from a backup folder", a mono path field and a secondary **Preview** pill. The preview states the counts in a sentence, lists the conflicts in 12px muted text, offers one select for them (Keep is the default), and has a primary **Restore** pill; the result is a status line that says restoring again adds nothing twice.

### Hybrid search — `components/external-search.tsx` (`ScopeSwitch`, `ExternalResults`)

- **Scope switch:** with a query in the library, the toolbar shows a small outline toggle group **All · Library · External** (the chosen one surface-raised with ink text), between the filter chips and Clear filters. The command palette shows the same switch in a row under its input, above a divider.
- **Outside your library:** a 20px title "Outside your library for “…”" and one 13px ink-muted line saying direct results come from free public catalogs searched on this computer and nothing is saved until you save it. Under `All` it follows the library results after 40px of space; under `External` it replaces them.
- **Provider group:** a 15px ink name, a raised "Direct" chip, the licence as an accent-text link, "Catalog from <date>" and "n of N" in 12px ink-subtle. A stale or failed provider adds one 13px ink-muted line with a warning triangle; a provider with no match says so in one line; a switched-off provider is not shown.
- **Result card:** a solid surface container (16px radius): 15px ink title truncated to one line with category chips on the right, a two-line 13px ink-muted description, a 12px ink-subtle attribution line ("Magic UI (magicui.design) · MIT"), then a secondary **Open** pill and a ghost **Save to library** pill. A result already saved shows a ghost "In your library" link instead; a result without a confirmed page has no Save. Save is a secondary pill, never the key.
- **Search on other sites:** a 15px heading, the line "These open each site’s own search page. They aren’t results.", and a wrapping row of 32px surface pills (external-link icon, the site's name, "saved source" in 12px ink-subtle).
- **Command palette:** direct results are groups headed "<name> · Direct · <licence>" with an external-link icon, the title and the description (or "In your library") in muted text; selecting opens the item's page in a new tab.
- **Settings rows:** a 160px ink-subtle label column beside the value from `sm` up; below `sm` the label sits above the value, so wide controls (the capture colour-scheme select) never push the page sideways.
- **Settings › Search:** the intro says catalogs are kept in the R2 bucket under `external-catalogs/`, not on this computer, and may add small R2 charges; a storage problem shows under the provider as a 12px ink-muted line with a warning triangle. One row per provider: a checkbox "Search <host>", a ghost Refresh catalog pill (the loading icon while it runs), and a 12px line with the item count, the catalog date and the licence link ("titles, descriptions and links only; no code" for React Bits). After Refresh, a toast says "<name> updated: N components"; within a minute of the last download it says the catalog was updated less than a minute ago and when to try again. While a new query loads, the previous results stay dimmed under their own query with a "Searching for “…”…" line, so nothing flickers and nothing is shown under the wrong query.

### Other resource types — `components/hidden-section.tsx`, `app/settings/page.tsx` (`LibrarySection`) (added 2026-11-18)

Direction "A · Switch in Settings" (design session `3c806f9d`, approved by the owner in PIVOT, 2026-11-18). Everything outside design (Knowledge, Skills, Export, Share package) hides behind one setting; nothing is deleted.

- **Settings › Library:** a section titled "Library" ("What PIVOT shows. Nothing here deletes anything.") with one `Row`, "Other resource types": a checkbox whose label is "Show prompts, snippets, coding rules, checklists, MCP configs and skills", and a 12px ink-muted helper (its `aria-describedby`) saying what it adds, that nothing is deleted, and how many such items exist. Toggling saves at once, keeps focus on the checkbox and announces "Knowledge and Skills added to the navigation" / "Knowledge and Skills hidden" in a polite live region. `#other-types` scrolls to it and focuses the checkbox. The Global skills row shows only while it is on.
- **Hidden section page:** a link to a hidden section or type keeps the page title (focused on arrival) and shows one solid surface card (14px radius, 24px padding, max 576px): "These types are hidden" in 20px ink, one 15px ink-muted line ("… are hidden in this PIVOT. Your items are still here."), and a secondary **Show them** pill on surface-raised (on a surface card the secondary pill takes the raised fill so it reads as a button), which turns the setting on and shows the section in place.
- **⌘K:** a "Hidden types" group with one row, "n matches in hidden types" and a **Show** shortcut, when a search matches hidden items; "Show other resource types…" (eye icon) in Actions while they are hidden.

### Session skills — `components/session-stack-rows.tsx` (`SessionStackRows`) (updated 2026-12-15)

Settings › Design stack is gone (2026-12-15): Claude chooses a design session's skills at its options question. What it recorded shows on the session page only.

- **Session Summary:** a **Skills** row in the session's Details, only when the session recorded its skills: one line per role ("ux ui-ux-pro-max", role ink-muted, skill ink), then each extra skill in ink with its job in ink-subtle ("scroll-craft · builds the scroll story"), the reason in one ink-subtle line, and "Your answer: “…”" in ink-subtle. No links, nothing to edit.

### Capture queue — `app/captures/page.tsx`

Page title, one line of explanation, then a filter (All, Queued and capturing, Failed and partial, Requested for later). Each run is a row: its state in words (danger, warning, or the mark at work), the item as a link, the time, **Cancel** or **Retry**, and a second line with the options, quality and error. "Worth a look" appears only when a site keeps failing or a new capture looks worse than an earlier one.

### Settings — `app/settings/page.tsx`

Page title, then a contents list on the left (Storage, Library, Capture, Search, Extension, Backup, Tags, Shortcuts; the current one on `selected`, sticky from `lg`) and the sections in one column on the right, each with an 18px heading.

### Add from URL — `components/add-url-dialog.tsx`

- Under the URL box, a warning line (12px, warning colour, triangle icon) says why Save is unavailable: "That doesn’t look like a link…", or how many entries will be skipped in a bulk paste. Already-saved URLs get the same line with a link to the saved resource.

### Inputs — `components/ui/input.tsx`, `textarea.tsx`

Inputs are 36px surface-raised pills with no border, 15px ink text, ink-muted placeholder; hover `selected`, focus outline accent-text. Textareas and the content editor use the 14px radius with the same fill. Labels above fields in 12–13px ink-muted.

### Overlays — `components/ui/{dialog,alert-dialog,popover,select,dropdown-menu,command,sonner}.tsx`

- See Elevation. Dialogs pad 20px and open with a short fade and zoom from 95%; their footer sits under a divider. Menus and popovers slide 8px in from their trigger. Toasts take the app's mode; a failed screenshot raises one that names the page and the reason, with **Open**.
- The command palette is a dialog up to 672px wide.

### Selection bar — `components/selection-bar.tsx`

Appears bottom-centre while items are selected: a floating panel (28px radius) with the count, then ghost actions (Copy for Claude, Export and Share package while Other resource types is on, Collection, Remove, Trash; in Trash: Restore and Delete forever in danger, confirmed in a dialog).

- **Add to collection** popover: "Find or create a collection…", the collections with their counts, and, for a new name, a row that creates it and adds the selection.

### Skill pack group — `components/skill-pack-groups.tsx`

A chevron toggle and the pack's name (20px), then `author · kind · N skills` in 14px ink-subtle; Website and Repository as 32px pills on the right; the description in ink-muted. Its skills are on the wall under it.

### Sources page — `components/source-groups.tsx`

- A 40px filter field at the top, sharing `?q=` with the search; Escape clears it.
- One section per category in a fixed order: a 20px heading with its hint and count, then the wall.
- Source info aside: a `surface` panel linking "Saved from this source · N →" and a small search form when the search URL has `{q}`.

### Skill guide — `components/skill-guide.tsx`

A `surface` panel: title, the invocation as a mono chip that copies on click, Source and Edit guide as ghost pills. Usage renders as Markdown; examples are mono rows on surface-raised that copy their prompt. Plugin skills show a "Plugin skill · read-only" note.

### Extension popup — `apps/extension/src/popup/popup.tsx`

400px wide, 13px body, the same tokens; saving a page takes two steps.

- **Type step:** "What are you saving?" in 13px ink, then a two-column grid of option rows (12px radius, 8px padding): a 32px surface icon tile, the type name in 13px ink and its blurb in 12px ink-muted. Hover and focus fill the row with surface; the type used last time starts filled and focused, with the accent-text focus ring. On a known site's home page Source starts filled instead, with a 12px ink-muted line under the question: "This is Dribbble’s home page, so Source is picked." Six common types, the rest behind a "More types" text button. The footer says "Pick a type to continue" in place of Save.
- **Details step:** a back pill (surface, arrow and the type name) to change type, the tab preview at the captured tab's own aspect ratio, up to the full width and 256px high, centred on surface (never cropped or stretched) with a solid surface-raised "Attach this view" toggle, the title field, then only that type's quick facets, each a combobox (see below). "More details" (12px ink-muted, chevron, with a hint of what's inside in ink-subtle) opens description, tags, notes, collection and the server-capture option ("Also capture a full-page screenshot"; for a Source "Take a screenshot in PIVOT", shown only when the view isn't attached, since the view already is a Source's first-screen shot). Save stays the one silver key in the footer.
- **Errors:** a failed save shows a danger line above the footer (× icon, 12px) and keeps everything typed. A rejected token adds an underlined ink "Open extension settings" button to that line, so the token can be fixed in the settings tab and Save pressed again. A token that is already wrong when the popup opens shows the Connect screen straight away, before anything is typed.
- **Already saved:** when the page is already saved as the chosen type, the warning line stays and the primary button reads **Save again**. On a PIVOT page the popup shows only "This is PIVOT itself. Open the page you want to save, then try again."
- **View tabs:** two small pills in the header (Capture, Library; the current one inverse), ← → switch them. **Library** shows a search field, "Saved from this page", "Saved from <host>", "Recently saved" (rows with a 56×36 thumbnail, the title in 12px ink, the type in 12px ink-muted) and "Waiting to sync"; managing items happens in PIVOT.
- **Already saved (type step):** a surface panel with a warning line ("Already saved 2 times. Open it, or carry on to save a new one.") and up to three rows (thumbnail, title, type and date, "Open existing"); "View all n" opens the library filtered to that page.
- **Collections** are pills, several or none: the three used most recently first, "All n" shows the rest. Picked ones are inverse with `aria-pressed`.
- **Saved:** the check, "Saved", the background-capture line, and Close, **Edit** and Open (focused). Edit swaps in a compact form (title, notes, the type's facets, collections) with Cancel and Save changes; "Changes saved" in success green confirms it.
- **Offline:** a surface note "PIVOT isn’t running. You can still save…" above the form. Saving shows "Saved locally" (a warning-coloured check) with the reason. Waiting saves are a collapsible surface panel ("2 saves waiting to sync", **Sync now**) whose rows show why they wait, with Retry and a two-step Discard for refused ones. The toolbar icon shows the waiting count on a white badge with a black count.
- **Add a state:** under the "Already saved" rows, an underlined 12px link "Add this view as a state of “…”" opens a surface-raised row: "Which state is on screen?", a pill select of states (and a name field for Other…), and a small **Add state** button.
- **Pick assets:** a fourth outline pill next to the section ones. It opens a surface panel of fieldsets (Images with 48×32 thumbnails and sizes, Icons (SVG) on a white 24px tile, Fonts (names only), Gradients with a 48×20 swatch and the CSS in mono), each row a checkbox. Files stop at 20 (the rest disable). "Save to “…”" with the file count is the action; the result shows as a status line.
- **Save a part of the page:** under the type grid, a 12px ink-muted line and three small outline pills (Select a section, Crop, Pick from a list). The list shows the page's sections as surface rows: the name in ink and the size in mono ink-subtle. While one is being captured: the loading icon and "Capturing the section…".
- **Section picker (on the page):** a full-window transparent layer with a crosshair, a 2px white outline with a dark ring (so it reads on light and dark pages) over the element or the box being dragged, and a black pill centred at the top with the keys ("↑ bigger · ↓ smaller · Enter to save · Esc to cancel").
- **Private page review:** a surface panel (14px radius) with "This page looks private" in warning, the reasons as a short list in ink-muted, one ink-muted paragraph, then the mask editor: the screenshot with solid black boxes (focusable; accent-text focus ring), "Add a box" (outline pill) with "or drag on the picture", and a checkbox list of the masks. Two checkboxes close it: "Attach this view" and "I checked it: upload this screenshot with these masks". Save stays disabled until the second is ticked.
- **Approval view:** opened from **Review** on a held save in the waiting panel (which opens by itself when something needs you): the title, the reasons, the same mask editor, then **Upload with these masks** (the one silver key), "Upload without the screenshot" and a two-step Discard.
- **Capture session:** a link-style line under the collection pills ("Keep saving into this collection until I end it (capture session)"); while on, a surface status bar at the top of the popup ("Capture session: saves go into Heroes.") with an underlined **End**.
- **Library › Elsewhere:** with a query typed, a two-option radiogroup (Library, Elsewhere; the chosen one inverse). Elsewhere lists inspiration sites as rows (external-link icon, name in ink, "saved source" in ink-subtle) that open their search in a new tab, and a 12px note that nothing is saved.
- **Options › Waiting saves:** a line saying how many saves wait on this computer, an outline **Export waiting saves** pill (downloads a file) and an "Import a file" pill; importing shows the count in a surface box first, with the primary **Import n** button.
- **Facet combobox:** a rounded surface field (18px radius, min 36px) holding the chosen values as 24px inverse chips with a remove ×, then a borderless input ("Add page type…"). The accent-text focus ring sits on the field, not the input. Focusing it opens a list right under it (surface-raised, 14px radius, soft drop shadow, up to 176px): the values already used, most used first, with their count in mono ink-subtle; typing filters them (names starting with the text first) and adds a "+ Create “text”" row. ↑↓ move the highlight (surface), Enter picks it, Backspace in an empty field removes the last chip. Nothing is highlighted until you type or press ↓, so Enter in an empty field still saves.

### Browser surfaces — `globals.css` base layer

Text selection is a neutral grey with ink text; the caret is accent-text; the scrollbar is a divider thumb on a transparent track; native controls take ink as `accent-color`. `color-scheme` follows the mode, so native controls and scrollbars switch with it.

### Public library — `apps/library`, and Prepare for the library — `components/library-*.tsx` (added 2026-12-31, design session `a0085eb8`, round 3 version 1)

- **The same interface as the app,** from the same files: header islands, dock, tabs, filters, cards, item page, menus, dialogs and motion. An account's rights add or remove functions; they never change how something looks. A part made only for the site uses the app's tokens and pills.
- **A visitor's first screen:** one line of what this is and the install command, then the wall of designs. Both go once the person is signed in.
- **A design:** words ¼ and a stage ¾, as on an item page. **Copy prompt** is the one primary action, joined to a menu of the other ways. The stage shows the picture first and runs the design over it.
- **Sign-in and Connect:** one plate in the middle of the page, the full logo centred on top, room around it.
- **Owner's pages:** Numbers draws columns and a pie only, in the soft chart style, and says what a column is. A draft says "Saving", "Saved" or "Not saved yet" under its status.

### Landing page — `apps/site` (added 2026-12-17, design session `7b3a1f88`; updated 2026-12-24, round 23 version 1 "Round 18 on a soft glow"; palette from design session `27894521`)

The public page is PIVOT designing itself: one 3D model of this page, taken apart, designed and put back together step by step as it scrolls. It wears PIVOT's own Slate & Mint, dark or light, and two other versions for a moment at Versions.

- **Looks** (`apps/site/src/index.css`, on `html[data-look]`, mapped to Tailwind colours `bg`, `surface`, `raised`, `ink`, `ink2`, `muted`, `acc`, `acc-text`, `on-acc`, `btn`, `on-btn`):
  - **Slate & Mint** (`data-look="slate"`, default): the app's dark and light tokens, 16px card radius and pills. The mode follows the system setting until the visitor picks one with the sun/moon switch (remembered in `localStorage` as `pivot-mode`, set by an inline script before the first paint).
  - **Paper** (`edit`): background `#e6e7e2`, ink `#1b1f1d`, Libre Caslon Text headings at weight 400.
  - **Steel** (`brut`): background `#cfd5d8`, ink `#080a0b`, Geist Mono capitals for headings, square corners on the model.
- **What the visitor changes** is a set of variables on `<html>`: `--accent` / `--accent-light`, `--headline` (1 or 0.84), `--button` (52 or 66px), and `data-type`, `data-corner`, `data-first`. The page and the model read the same ones, so they never disagree. Every accent has a value for dark and one for light (`src/refs.ts`), each at least 5:1 as a fill against its text and as text on the page.
- **Background:** one soft radial glow behind the object, mixed from the accent and a cool blue, fading into the page background, with a faint grain against banding. No walls, floors, grids or scenery: the object only casts a soft shadow.
- **Type:** headings Geist 500, −0.04em, balanced: the hero `min(6.5vw, 12svh)` (phones `min(13vw, 7svh)`), steps `clamp(38px, 5vw, 76px)` (phones 40px); leads 17–20px; commands in Geist Mono. The 3D letters are extruded from the same font files.
- **Layout:** a glass pill bar at the top (wordmark, How it works, GitHub, the mode switch, Install). On landscape screens the words stand on the left in a third of the width and the object on the right; Approve puts the words on top and three models below; on portrait screens the words come first and the object under them. Steps are 150–310 svh tall with their words pinned.
- **One accent fill per screen:** the install command in the hero and on the finished page, the pressed keys at Options, Approve at Approve. The bar's Install is ink until a version is approved, then takes the accent.
- **3D objects:** upright and seen from the side, with real thickness, in matte coated materials (Paper: paper grain; Steel: brushed metal), one key light from the upper left with a soft shadow, and a glow that follows the accent. Text on the model is real type: the headline as geometry, the rest as canvas textures drawn from the page.
- **Motion:** the camera follows the scroll with a light damping (about 0.12 s) and holds still at each step's end; parts that react (keys, chips, notes, the rack) are springs of 0.3–0.8 s that can be interrupted; "Still" at Options cuts between steps instead.
- **Coming and going:** nothing pops. While steps change, the words keep their place and fade within 34px of travel, the last step's before the next one's; the next object comes in as the last one leaves, from below on landscape screens and from the right on portrait ones, so neither crosses the words. The versions beside Approve slide out sideways, its button rises and sinks, pins and labels grow in and shrink away (0.3 s). A model that is rebuilt (typeface, corners, mode) dissolves from its last picture (0.48 s); a new look eases the page's colours over 0.9–1.2 s while headings change letters behind a short fade; a changed line fades in anew. The renderer draws only while something moves.
- **Touch and pointer:** the cursor says what a part does (grab, press, pin, move the seam). A vertical swipe always scrolls; only a sideways drag moves the seam or the rack.
- **Without 3D** (reduced motion, no WebGL2, or a window that is neither portrait nor at least 768 × 560, such as a phone on its side): the same words with a still picture per step whose edges fade out, the references as a grid, nothing moving.

## Do's and Don'ts

### Do:

- **Do** keep at most one silver key per screen, and make it what the screen is for.
- **Do** let brightness carry the order of things: ink for names, ink-secondary for controls, ink-muted for facts.
- **Do** show selected and current with a fill, or an outline all the way round.
- **Do** put lists of pictures on the wall: equal columns, names under every one: `CARDS` for saved items, `WALL` for design sessions.
- **Do** use a segmented switch to pick one, chips to combine several, and words alone for tabs.
- **Do** check new text colours at 4.5:1 on canvas, surface, surface-raised and selected, in dark and light.
- **Do** add a colour as a token pair (dark in `:root`, light in `html.light`), never as a literal in a component.
- **Do** use the motion tokens, and give every travel a still version for reduced motion.
- **Do** hide what the owner doesn't act on: ids, digests, paths, origins, timestamps, file counts, scan details and key hints go behind a closed fold or into a tooltip (keys also as `aria-keyshortcuts`). A scan that found something keeps a one-line warning visible.
- **Do** give a header its main actions as labelled pills and everything else in one ⋯ menu, with words on every item; a destructive item comes last, after a separator, in danger.
- **Do** say where a thing stands in words, with one next move beside it.

### Don't:

- **Don't** use a hue outside danger, success and warning, for anything PIVOT draws.
- **Don't** draw a line down one edge of a selected, current or highlighted item, whatever its colour.
- **Don't** use glass, blur, coloured glow or tinted shadows, or a gradient that isn't one of the metal finishes.
- **Don't** wrap a card's picture and words in a tile, or put a border or shadow on work shown on the page.
- **Don't** use weights above 500, sizes below 12px, or `font-size` on `html`.
- **Don't** scale or lift thumbnails on hover.
- **Don't** signal state by colour alone; danger, success and warning always carry a word or an icon.
- **Don't** put ids, digests, paths or timestamps in a page's first view, or `<kbd>` key hints in a drawer or side panel.
- **Don't** add a second ⋯ menu to a header, or icon-only actions beside it: every action outside the menu has a word, except back, full screen and the arrows between items.

### Copy in the UI

- **Do** write in English, sentence case, from the user's side: buttons name the action ("Add", "Copy for Claude", "Move to trash"), toasts confirm it in the past tense ("Copied for Claude · ~1.9k tokens"), errors say what happened and what to do.
- **Do** call the action that copies an item for an agent **Copy for Claude**, never "Context".
- **Do** show counts as plain numbers in ink-subtle or mono.
- **Don't** use "Submit", "OK", or emoji anywhere in the UI.
