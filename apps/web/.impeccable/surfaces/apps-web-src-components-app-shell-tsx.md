---
version: 1
slug: "apps-web-src-components-app-shell-tsx"
primary_target: "apps/web/src/components/app-shell.tsx"
related_targets: ["apps/web/src/app/globals.css", "apps/extension/src/styles.css"]
---

# App shell: library, knowledge, sources, skills

Scope: the whole web app shell (top bar, section nav, library views, detail pages, overlays) plus the Chrome extension popup. Visitor mode: Operate. The owner saves inspiration and pulls it back while designing or briefing Claude Code. The task is to find, filter and hand off. The content is saved screenshots and notes, which must keep their true colour. Constraint: dark and light Slate & Mint (system setting, with a switch in the top bar), text at least 4.5:1 in both.

## Direction contract

THESIS: The owner's light source is the work itself. The chrome is calm cool slate, in dark or light, with one mint voice, so the saved screenshots are the only colour that matters. It refuses both the warm, hot "kiln" it replaced (design session 27894521, 2026-12-23) and the neutral grey gallery with one blue accent.
OWN-WORLD: Dark: slate #101416 with surface steps #171c1f and #1f2629, ink #e2e8ea. Light: white with #f3f6f7 and #e8edef, ink #172024. One mint fill marks the primary action (#63d0b5 with #0d1614 text dark; #187b66 with white text light). Mint Signal (#82dbc5 dark, #167361 light) is used for links, focus and selection. Frosted glass, with a 1px edge and 24px blur, covers the chrome and overlays. Cards stay solid. Controls are pills. Every colour is a token pair (:root and html.light).
STORY: The owner sees the section nav first, then the tag pills, then their screenshots. They save with one primary action and open menus that float as glass over the work.
FIRST VIEWPORT: A sticky glass top bar holds the logo, the section nav, the search pill, the light/dark switch and the action pills, with the search field below it on phones. Mint light pools inside the glass behind the solid search field, and a glowing seam runs along the bar's lower edge. Below it are the display title and count, the tag pills, the Type/Sort row, then the grid of 16:10 cards. The mint Add button is at the top bar's right end.
FORM: The signature move is mint light caught in the glass top bar (glow core, glow, glow deep) behind the solid search field, plus a glowing seam along the bar's lower edge. It never sits under page text. seed: none (pinned by owner)
FINISH: unreviewed and undocumented is unfinished; finish review and documentation before the final report.
