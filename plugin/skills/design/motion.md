# Motion

Shared by `pivot:design` and `pivot:redesign`. Motion is part of the design: it is classified, briefed, previewed,
approved and checked like layout and type, never added as an effect during the build. Most screens need little or
none: don't force animation onto work that doesn't ask for it.

## 1. Levels

| Level        | What it covers                                                                                                                                                   | Mockups                                                          |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| **None**     | Only what the interface needs to work: instant state changes, the platform's own focus and scroll.                                                               | Static                                                           |
| **Standard** | Micro-interactions, hover and focus feedback, entrances, modal / accordion / tab / toggle transitions.                                                           | CSS motion in the PIVOT mockups (§5)                             |
| **Advanced** | Scroll storytelling, pinned sections, scroll-linked sequences, parallax, SVG morphing, interactive illustrations, complex timelines, 3D. Always with a fallback. | Directions first, then an executable preview of the top 1–2 (§5) |

## 2. Classify

At `pivot:design` §1 (or `pivot:redesign` §0), write one line:

`Motion: none | standard | advanced — <reason> (auto | set by you)`

- **The user's words decide** when they say anything about motion ("no animation", "subtle transitions", "scroll
  storytelling like X"), and so does their answer at `pivot:design`'s §1 options checkpoint: mark it `set by you`.
- **Otherwise classify from the surface and the request** (`auto`):
  - **standard, with the everyday set of [craft/motion.md](craft/motion.md), for every app screen** (console, dashboard,
    admin, settings, forms and tables in them): hover, press, menus, dialogs, rows that open, loading. `pivot:console`
    decides it, so no motion skill is needed. **none** there only when the user says so, never because the screen is
    full of data or an earlier session had none;
  - **none** by default elsewhere, and for docs and fixes that don't mention motion;
  - **standard** when the request or the brief's directions involve interaction feedback or transitions (a toggle,
    tabs, a menu, a modal, a carousel, entrance of a hero), or the project's design system defines motion tokens the
    surface should use;
  - **advanced** only when the request asks for one of the Advanced effects, or a chosen reference's evidence (§3)
    shows it as the point of the page.
- **Re-check once, after the user picks references** (`pivot:design` §4): the picks can raise the level; the user can
  lower it. A level the user set is raised only with their yes. Don't change it again after the brief unless the user asks.
- Write the level in the brief header. Level **none** adds nothing else to the workflow.

## 3. Motion references

A screenshot can't show motion. For every reference that informs motion, say what you actually saw:

| Evidence                   | Meaning                                                                                                  |
| -------------------------- | -------------------------------------------------------------------------------------------------------- |
| `observed live`            | You opened the page in a browser tool (with the user's permission) and triggered the behaviour yourself. |
| `motion table`             | You read the reference's motion table in PIVOT (`get_reference`): numbers, not pictures.                 |
| `keyframes`                | You looked at the reference's motion keyframes in PIVOT.                                                 |
| `video exists, not viewed` | PIVOT holds a motion recording (`motionEvidence` says observed) but you didn't look at its keyframes.    |
| `screenshot`               | Only still images.                                                                                       |
| `metadata only`            | Title, description, catalog text.                                                                        |

- **What PIVOT holds.** `get_reference` returns `motionEvidence`, read from what PIVOT's capture stored and never
  guessed:
  - `classification: "observed"` only when PIVOT recorded the page while scrolling it. `source` says how and when
    (method, capture date, viewport, final URL), `recording` has the duration, `keyframes` lists stills in scroll
    order with their `scrollY`, and `limitations` says what the recording can't tell;
  - `classification: "unknown"` when there is no recording: every reference saved without motion capture. Anything you
    write about its motion is **inferred** (or observed live, if you open it);
  - PIVOT never labels anything inferred itself: that label is yours, in the brief.
- **The motion table** (a recording made since motion tracks exist): `get_reference` adds `motion`, one line per
  item, most visible first: trigger (load, a scroll position, a scroll range), the element, properties from → to,
  duration, delay, easing, stagger, pin or parallax. Each item says where its numbers come from:
  - `exact`: the page declared it (a CSS transition or animation, a Web Animation, a GSAP tween or ScrollTrigger).
    Use its numbers as they are;
  - `measured`: PIVOT watched the element change frame by frame and fitted the samples. Durations are within about
    one frame (33 ms) and read slightly short for motion run by scripts; the easing is named with its fit error, and
    `custom` when no standard curve fits;
  - `seen`: a canvas or video whose pixels move while the page rests. Only where and when, no numbers: what it does
    is in its filmstrip, or inferred.

  **Hover and click** (under their own heading): PIVOT tried one element of each kind (a nav link, a card, a tab,
  a disclosure…), so an item there is the observed hover or click of that kind, not of every element. It never
  pressed links, forms or anything that buys, signs in or sends, so what those do is still unknown.

  **Filmstrips:** items ending in `filmstrip` have one, about 400 tokens: `get_reference_images` with
  `which: "motion"` and `item: "M3"` shows five frames of that motion, cropped to where it happens, with their times.
  Look at one only when the numbers leave the look open (what a reveal uncovers, how a `seen` canvas moves); the
  page may scroll between its frames.

  Read the table before the filmstrips and keyframes, and look at keyframes only for what neither can say (how a
  section looks mid-motion). Cite items by reference and id in the brief's Motion block ("Linear M3: fade + rise 8px, 333 ms,
  cubic-bezier(.23,1,.32,1), measured"). An item from the table counts as observed evidence for its numbers; what it
  can't show (hover or click on elements PIVOT didn't try, the timing of a `seen` item, the look of motion without a
  filmstrip) is still inferred
  unless seen another way; a filmstrip you looked at counts as observed for what it shows.

- **Look at it:** `get_reference_images` with `which: "keyframes"` sends the keyframes (page with `fromSlice`), and
  `which: "states"` the interaction-state stills. They count toward the image budget. The video can't be viewed
  through MCP.
- **What keyframes prove** (without a motion table): what was on screen at each scroll position, while PIVOT scrolled top to bottom with no
  pointer. Not timing, easing, or what happens between two frames (inferred); nothing about hover, click or focus
  (not exercised). A state still shows how a state looks, not how it moves.
- **Name the gaps:** when an essential motion item has no observed evidence, say so in the brief's Motion block
  ("no recording", "scroll only", "between keyframes: inferred"), and treat it as a reason for the executable preview,
  not as settled.
- Describe, where the evidence allows: trigger; behaviour; sequence; timing and easing; interaction states; relation
  to scroll; responsive behaviour; reduced-motion behaviour; the source link.
- Mark each of those as **observed** or **inferred**. Never describe an animation as seen when you only had a still or
  text; "probably fades in" is inferred.
- For animation components outside the library, `search_external` with generic words ("animated tabs", "scroll
  reveal"); their results are metadata only unless you open them. `category: "motion"` lists motion sites to browse
  (search links only, not references).

## 4. Motion block in the brief

Only when the level isn't **none**. Keep it proportional: about 6 lines for Standard, up to about 15 for Advanced. Tag
each item **essential** (it defines the direction; the user must see it before approving) or **detail**. Number the
items **M1, M2…** in the Item cell; a number stays with its item for the whole session (a changed item keeps it, a new
one takes the next), because QA (§9) traces every result to it.

```md
**Motion:** <standard | advanced> (<auto | set by you>): <objective: what the motion is for>

| Item        | Trigger → behaviour              | Timing / easing    | Reduced motion      | Tag       |
| ----------- | -------------------------------- | ------------------ | ------------------- | --------- |
| M1 · <name> | <click on X → thumb slides to Y> | <200 ms, ease-out> | <cross-fade 150 ms> | essential |

- **References:** <title (evidence): take / leave>
- **Responsive:** <what changes on phone>
- **Performance:** <transform and opacity only; budget, e.g. no layout shift, 60 fps on a mid-range phone>
- **Fallback:** <what shows without scripts or support> (Advanced)
- **Technology:** <CSS | WAAPI | GSAP (+ the plugins used) | the project's existing library>, because <reason> (§7)
```

## 5. Previewing motion

The user must be able to see each **essential** item before gate 2 (§6).

- **CSS motion in PIVOT (Standard).** Mockups saved with `save_design_mockups` keep inline CSS but lose every
  script. Transitions, `@keyframes`, `:hover`, `:focus-visible`, `:checked`/`:target` state tricks and CSS
  scroll-driven animations (`animation-timeline`) can show most Standard motion. Also draw the end states statically,
  so the version reads without motion. The session page has **Replay** (a fresh frame, so motion restarts with
  nothing left from the last run) and a line saying whether the browser has reduced motion on.
- **Interactive preview (Advanced, or any essential CSS can't show).** Build only the top 1–2 directions as
  interactive prototypes, in the same scratch folder, and save them in the same `save_design_mockups` round as the
  static versions with `interactive: true`. Their scripts never run on PIVOT's page (it shows them without scripts and
  labels them Interactive), so **all their content must show without scripts**: hide things for an entrance only from
  a class the script adds (`document.documentElement.classList.add("js")`, then `.js .reveal { opacity: 0 }`), never
  from plain CSS. Open them for the user with
  `node <skill>/scripts/preview.mjs <sessionId>` (Bash `run_in_background`; `--url` when PIVOT isn't at the default):
  - a separate Chromium window with tabs per version, Desktop / Tablet / Phone, **Motion: reduced** (browser
    emulation), Replay and Compare;
  - every version is fetched from PIVOT and checked against its digest first, and the window names each version's id
    and digest, the same digest PIVOT shows next to **Approve this version**. One mismatch and it shows nothing
    (exit 2);
  - the window's only way out is motion QA's gate (only the preview's own origin; PIVOT is never reachable from it),
    with WebRTC and DNS off; each version runs in a sandboxed frame that can't reach the window's controls, and the
    preview serves only the checked versions from memory, never a file, each only with its own token (so one version
    can't load another under its label) and only to its own address. It can't approve anything: the user approves
    in PIVOT or in the chat, bound to the same digest.
  - Tested (`packages/mcp-tools/test/preview.test.mjs`, Chromium headless shell): with the versions' own policy
    switched off, the gate alone kept fetch, XHR, images, WebSocket, EventSource, forms, frame navigation, a loopback
    alias, PIVOT's address and WebRTC from leaving, and `file://` from reading; a mockup couldn't reach the window's
    page or its reduced-motion control, and a crashed window came back with the same checked versions. Not covered:
    browsers other than Chromium, and DNS (the switches turn it off; it isn't measured).
- **Executable local preview (fallback):** when PIVOT can't store the round or the preview can't start (no Chromium:
  `pnpm setup:browser` in the PIVOT repo), run the local viewer with the prototypes marked interactive:
  `node <skill>/viewer/make-viewer.mjs <folder> --title "<surface>" --interactive <n,…>`.
  - Scripts must be inline or local files inside the folder (a library copied from the target's own
    `node_modules`, when its licence allows). For a GSAP prototype, copy `gsap.min.js` and the plugin files it uses
    from the target's `node_modules/gsap/dist/` when it has them, otherwise from `npm pack gsap` unpacked in the
    scratch folder; never install GSAP into the target before approval (§7). Nothing is fetched: the viewer runs each version in a sandbox with no
    network, no access to other files, no navigation of the page and no popups, and lists anything it removed. Each
    version shows a content **digest**; a choice copied from the viewer names it.
  - **What is tested and what isn't** (`scripts/qa/preview-checks.mjs viewer`, Chromium): fetch, images, styles,
    WebSocket, `sendBeacon`, forms, nested frames, `object`/`embed`, popups, top navigation, reading the viewer page,
    storage and other local files were all blocked before any request left. A script navigating its own frame
    can't be blocked by any policy: in the checks that request didn't leave either, and the viewer then stopped the
    version, but don't rely on it, so keep prototypes free of redirects. Not covered by the checks: DNS prefetching
    (the viewer asks the browser not to prefetch, unverified) and WebRTC from an interactive script in the browser
    you open the viewer in (`motion-qa.mjs`'s own browser turns WebRTC off, with the limits in §9), and browsers
    other than Chromium.
    The inliner's markup rewriting is a
    convenience, not the protection: the sandbox and the policy are.
  - Static versions stay script-free in the viewer too.
  - Save the static versions (and a static stand-in for each prototype) to PIVOT as usual, so the session holds them.
- **Reduced motion uses the browser's own media query**, never a rewrite of the mockup's CSS or a fake `matchMedia`.
  Three kinds of evidence, never merged into one:
  - **browser emulation** (Chrome DevTools › Rendering › _Emulate CSS media feature prefers-reduced-motion_, or
    Playwright): checked in Chromium, both `reduce` and `no-preference`, live and after Replay, to reach the static
    and interactive versions in the local viewer and PIVOT's mockup frame, and to flip both pages' indicator;
  - **the OS setting** (macOS/Windows/iOS "Reduce motion"): the native path, but not checked automatically: it is
    verified only when the user turns it on and says what they saw;
  - **a real device**: unverified unless the user checked it.
    The local viewer and PIVOT's session page show which setting the browser currently reports.
- A recording, keyframes, a screenshot or a description is not an executable preview. A `motion-qa.mjs` run on the
  preview with `--video` (§9) may go with it as evidence of reduced motion and phone width, never instead of it.
- **Check it yourself before gate 2:** open the preview with the browser tool you have and trigger every essential
  item. An item you didn't see run doesn't count as previewed: fix the prototype, or offer the exception (§6).

## 6. Approval (inside gate 2)

There is no separate motion approval: the user approves the direction **and** its motion at gate 2.

| Level    | Before gate 2 can approve                                                                                                                                                           | The line the user adds to their approval note in PIVOT                                                                                                                |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| None     | Static mockups.                                                                                                                                                                     | –                                                                                                                                                                     |
| Standard | Each **essential** item visible in CSS motion in PIVOT or in the local viewer, and seen running by you; details may be described.                                                   | `Motion: standard — previewed (pivot-css \| local, digest <d>) — essentials: <list>`                                                                                  |
| Advanced | **Every essential item in the interactive preview** (`preview.mjs`, or the local viewer as fallback), seen running by you. Screenshots, keyframes, recordings and text don't count. | `Motion: advanced — previewed (pivot-interactive \| local, digest <d>) — essentials: <list> — reduced motion: <emulated \| OS setting, by the user \| not previewed>` |

- **Exception.** If an essential item can't be previewed, say which one, why, and what the user would approve
  instead, in the gate-2 message itself (not as an extra step), and ask once. Only an explicit yes counts: the user
  adds `Exception (owner): "<their words>" — essentials not previewed: <list>` to their approval note in PIVOT, or
  you quote it in the `note` of `record_chat_approval` when they approve in the chat. Without a preview or that yes,
  don't build:
  don't call `set_design_status` with `building`.
- An approval made in PIVOT counts for motion only when the user could see the preview (the version itself, or the
  local preview of the version they approved) and the note doesn't reject the motion. A static version or its
  screenshot is never counted as the executable preview.
- **What an approval is bound to:** an approval of a version saved in PIVOT stores that version's id and its content
  digest (its HTML and whether it runs scripts): an approval made in PIVOT does it from what the page showed, and a
  chat approval does it with `mockupId`, which PIVOT requires once the session has mockups. Only the newest approval
  since the session last went back to exploring counts (`currentApprovalId`); `get_design_session` says whether its
  version still matches (`binding.status`), and `building` is refused if it doesn't. A local preview is named by its viewer digest in the
  `Motion:` line; that prototype isn't stored in PIVOT, so keep its folder until the build is checked.
- A note or reply that changes an essential item is a major change: back to gate 2.

## 7. Technology

Choose by level, and write the choice and its reason on the brief's **Technology** line. The user's answer at
`pivot:design`'s §1 options checkpoint (motion technology) wins over these defaults.

1. What the target project already uses for motion comes first, at any level: its CSS conventions, or a motion library
   already installed (GSAP, Motion, Rive). Don't add a second library beside one it has; if the user picked GSAP and
   the project uses another, say so and ask.
2. **Standard:** CSS transitions, `@keyframes` and scroll-driven animations. The Web Animations API for a sequence a
   script must control. No library.
3. **Advanced: GSAP** (the `gsap` package): ScrollTrigger for scroll-linked and pinned sections, timelines for
   sequences, its plugins (SplitText, Flip, MorphSVG, Draggable…) for what they cover; plus `@gsap/react` in a React
   or Next.js project. GSAP and all its plugins are free, also for commercial use, under GSAP's own licence (not MIT):
   name it in the brief. Rive or Lottie only when the asset exists.
4. CSS stays the choice for Advanced only when every essential item is plain CSS work: say why.

Never add a dependency without that reason in the approved brief: the approved **Technology** line is what allows
installing GSAP (or any library), with the project's own package manager, in the build step only, never before
approval. The `gsap-*` skills are consulted only when GSAP is the chosen technology (§8, §9).

## 8. Build

- Animate `transform` and `opacity`; no layout shift.
- Every motion has a reduced-motion path (gentler or none), exactly as briefed.
- Interruptible: a second input retargets, doesn't queue or jump.
- Clean up on unmount: listeners, observers, timelines, `requestAnimationFrame` loops.
- Keep the approved timing and easing; a different feel is a deviation (`pivot:design` §10).
- **With GSAP** (§7), consult the `gsap-*` skills for the API, reading only the ones the build uses (`specialists.md`
  §2): `gsap-core` always; `gsap-react` in React or Next.js, `gsap-frameworks` in Vue or Svelte; `gsap-scrolltrigger`,
  `gsap-timeline`, `gsap-plugins` or `gsap-utils` for the features used. Register every plugin, scope and revert
  animations on unmount (`useGSAP` or `gsap.context()`), and give each item its briefed reduced-motion path with
  `gsap.matchMedia()` and `prefers-reduced-motion`.

## 9. QA

With GSAP, also check the build against `gsap-performance` (transforms and opacity, no layout thrashing, batched
ScrollTriggers, `will-change` only where needed), consulted with `animation-performance`.

Motion QA checks the build against the **approved** Motion block, and keeps four things apart: what the brief
intended, what was observed running, what is inferred or unverified, and what deviates.

1. **Read the approved brief** with `get_design_session` (the latest `approved` or `major_change` brief, and the
   approval's `details`). Save its markdown in the scratchpad as `brief.md`, never in the project.
2. **Write the plan** in the scratchpad: one entry per Motion item, with the brief's M-number, name and tag, and only
   what the brief states:

   ```json
   {
     "project": "<name>",
     "projectPath": "<target repo, for its git revision>",
     "brief": { "session": "<session id>", "brief": "<brief id or milestone and date>", "approval": "<decision id>" },
     "target": { "url": "http://127.0.0.1:<port>/<page>" },
     "items": [
       {
         "id": "M1",
         "name": "Hero entrance",
         "tag": "essential",
         "intent": "<the brief's Trigger → behaviour cell>",
         "reference": "<reference and evidence label, if any>",
         "trigger": "load",
         "target": "#hero h1",
         "expect": { "animates": true, "properties": ["opacity", "transform"], "end": { "opacity": "1" } },
         "reduced": { "animates": false, "end": { "opacity": "1" } }
       }
     ]
   }
   ```

   - `trigger`: `load`, `scroll` (`{ "type": "scroll", "to": "<selector>" }`), `hover`, `click` or `focus` (`"on"`
     names the element to act on when it isn't the one that moves), or `other` when no automatic input can start it.
   - `expect`: whether it moves, the properties that must change, the final computed values. `durationMs` and `easing`
     only when the brief states them; they are compared exactly with what the running animation declares, and when it
     declares none (motion run by a script) with what is measured on screen, within one frame (33 ms) on the brief's
     own curve.
   - `expect.reference`, when the brief's Motion block cites a reference item for this motion (from PIVOT's motion
     table): `{ "label": "Linear M3", "durationMs": 333, "easing": "cubic-bezier(.23,1,.32,1)", "source": "measured" }`,
     its numbers copied from the table. The build is compared with it within one frame and by curve ("matches
     reference"). Only when the brief means to match it; a deliberate difference is a decision, not a check.
   - `reduced`: what the brief's Reduced motion cell says: `animates: false`, or a briefed alternative
     (`animates: true`, `properties: ["opacity"]`, `notProperties: ["transform"]`), and where it ends. Without it the
     item can't pass: turning everything off isn't assumed to be right, and content must still reach its final state.
   - `budgets` (`cls`, `longFrames`) only from the brief's Performance line. Never invent a value or a tolerance the
     brief doesn't state.
   - `target` may instead be `{ "file": "<path>" }` or a mockup folder shown through the viewer
     (`{ "viewer": "<folder>", "version": <n>, "interactive": true }`), to check a preview before gate 2.

3. **Run it:** `PIVOT_URL=<PIVOT's address> node <skill>/scripts/motion-qa.mjs <plan.json> --out <scratchpad>/motion-qa --brief <scratchpad>/brief.md`
   - It performs each trigger with real input (page load, the scroll wheel, the mouse, Tab), at desktop and phone
     width, with full motion and with the browser's reduced-motion emulation, and each twice: the second run is the
     Replay, from a fresh page (in the viewer, its own Replay button). It waits for the page to stop moving before a
     trigger, and a hover or click is only made when nothing covers the element.
   - It writes `report.md`, `report.json` and screenshots (`--video` adds recordings) to `--out`, which must be a new,
     empty folder, with a run id, their sha256, the browser, the preview's identity and the brief's.
     `node <skill>/scripts/motion-qa.mjs --verify <out>/report.json` re-checks the files later: missing, changed or
     stray ones are named. It proves the files match the report, not that the report is genuine.
   - Previews must be local (a loopback URL, a file or a mockup folder), never PIVOT's own app. The browser can reach
     only the preview's exact origin (its own WebSocket, such as a dev server's reload channel, included): not another
     port or another name for this machine, and not other hosts, redirects, WebSockets and workers included. Every
     connection goes through a gate the script runs. WebRTC is turned off by two layers: Chromium switches that allow
     UDP only through the gate (which carries none), and an init script that removes the WebRTC constructors. How
     each layer holds depends on the binary, and the report names the one that ran. Measured on Chromium 156: the
     headless shell motion QA starts by default obeys one switch name and full Chromium the other, so both are
     passed; the init script reached every frame tested in the headless shell, but in full Chromium not a sandboxed
     `srcdoc` frame, nor reliably a frame inside one (Chromium doesn't hold those back for it, so on a busy machine
     they run first): there the switches are the only layer. With both layers, a test sees no STUN packet reach another address of the machine from the page
     or any tested frame, on each binary installed. That is evidence for those builds, not a guarantee for others.
     The browser is set to resolve no host name itself, and the gate resolves what it lets through; that the browser
     made no DNS lookup at all wasn't measured. A preview that needs WebRTC can't be observed here.
     `--allow-origin <origin>` adds another local origin the preview
     needs (an API on another port), and `--allow-remote` adds public hosts (never this machine or a private network).
   - Requests that could change data (anything but GET, HEAD and OPTIONS) are blocked, so a click can't delete or
     submit anything; the report lists them. `--allow-writes` lifts that, only against
     data that may change.
   - **Before using `--allow-origin`, `--allow-remote` or `--allow-writes`, stop and ask the user**, in chat: name
     the flag, what it would open (the origin, the hosts, the writes) and why the check needs it. Use it only after
     their explicit yes, for that run, and say in the QA summary that they agreed. Without a yes, run without it and
     report what that leaves Not Verified. The same applies to pages that load remote resources (`specialists.md` §4).
   - The flags only switch the script's behaviour. Typing one is not an authorization, and the script can't tell
     whether the user agreed: the authorization is the user's reply. A field in the plan never sets them.
   - Exit code: 0 Pass, 1 Fail, 2 Not Verified, 3 couldn't run.
4. **Read the report** and look at the screenshots of every failed item. Each item is **Pass**, **Fail** or **Not
   Verified**:
   - **Pass** only when every check was executed and observed as briefed, at every viewport, with Replay and reduced
     motion. Reading the source, a screenshot or a guess never makes a Pass.
   - **Not Verified** when anything couldn't run or be observed: the element wasn't found or was covered, the trigger
     can't be performed (`other`) or scrolling never reached it, the page never settled, the motion had already
     finished when watching began or didn't settle in the window, the element disappeared, the replay didn't run, the
     brief gives no reduced-motion behaviour, the motion declares no timing and couldn't be measured (it started before
     watching, or nothing watched moved enough), or its easing has no single curve to compare (`steps()`, a spring).
   - A final state alone never proves the trigger: the element must be seen moving after it.
   - **Timing evidence** comes in two kinds, and the report counts both: `declared timing` is what the running
     animation declares (exact), `measured timing` is what was measured on screen for motion that declares none (read
     in every animation frame and fitted with PIVOT's own code, within one frame). Say which in the QA summary, with
     what stayed Not Verified. Smoothness (dropped frames) isn't measured.
   - The **overall** status is Pass only when every essential item of the approved brief passed, with every brief item
     traced to a check. A failed detail item is listed but doesn't decide it.
   - If the script couldn't run (exit 3: no Playwright or Chromium), every item is Not Verified. Say so; never put
     screenshots in its place.
5. **Check by hand what the script doesn't cover**, in the browser, at desktop and phone width: the feel of the timing
   and sequence, keyboard order, the fallback (Advanced), fidelity to the approved preview, cleanup after leaving the
   view (listeners, observers, timelines), and accessibility (focus visible, nothing that flashes). Say which of these
   you looked at.
6. **Act on it** as `pivot:design` §10 says: fix a bug and run the plan again; a departure from the brief is a
   `deviation`; a material change goes back to gate 2.

Report the result in the QA summary: the overall status, each essential item with its result, and the report's path.
Keep apart what you generated, what you looked at and what you hand over (`pivot:design` §10). A behaviour you
couldn't trigger or measure is unverified, never a pass. Reduced motion checked by the script is **browser
emulation**; the OS setting and a real device are unverified unless the user checked them and said so.

## 10. Budgets

- Executable prototypes: the top 1–2 directions only.
- Motion references: they share the task's image budget.
- A motion specialist counts toward the specialist limits (`specialists.md` §2).

## In `pivot:redesign`

- A change to motion behaviour is an **interaction** change, so it is **Major**.
- A Minor (styling-only) redesign keeps existing motion exactly as it is, and its checks confirm that.
