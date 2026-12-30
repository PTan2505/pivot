---
version: 1
slug: "apps-web-src-components-app-shell-tsx"
primary_target: "apps/web/src/components/app-shell.tsx"
related_targets: ["apps/web/src/app/globals.css", "apps/extension/src/styles.css"]
---

# App shell: library, sessions

Scope: the whole web app shell (header, dock, library views, item pages, design sessions, overlays) plus the Chrome extension popup. Visitor mode: Operate. The owner saves inspiration, pulls it back while designing or briefing Claude Code, and approves designs. The content is saved screenshots and mockups, which must keep their true colour. Constraint: dark and light Titanium (system setting, with a switch in the header), text at least 4.5:1 in both.

## Direction contract

THESIS: Machined metal on black. The interface is black and silver only, so the saved work is the only colour. It replaces Slate & Mint (design session 1b793901, round 7 "Two modes", approved 2026-12-29).
OWN-WORLD: Dark: #080809 with steps #141415, #1f1f20 and #2f2f2f, ink #fafafa. Light: white with #f4f4f5, #e9e9eb and #dfdfe1, ink #080809. One silver key marks the primary action. Solid surfaces; no glass, blur, glow or accent hue. Controls are pills, pictures have 16px corners. Every colour is a token pair (:root and html.light).
STORY: The owner sees which mode they are in, then the wall. They narrow it with Tags, open a picture into its page, or go to the session that waits for them.
FIRST VIEWPORT: One header row: the wordmark, Library / Sessions, the search pill, the quiet icons and the silver Add. Under it one line of tabs and controls, then three equal pictures per row with their names.
FORM: The signature move is the mark, three blades around a centre: it turns while PIVOT works. Pictures travel from the wall to their page. seed: none (pinned by owner)
FINISH: reviewed in the browser at 1440, 834 and 390, dark and light, on 2026-12-29; documented in DESIGN.md.
