# Build and QA

The second half of [the design workflow](SKILL.md), from the approval to `done`. Section numbers go on from there; §1 to §8 are in that file.

## 9. Build

- **Before the first edit,** call `set_design_status` with `status: "building"`. It only succeeds on an approved session; if it refuses, follow its message instead of building.
- **An approved DESIGN.md change is the first edit:** apply the round's diff exactly (`git apply --check`, then `git apply`), stop if it doesn't apply, and never commit it for the user ([feedback.md](feedback.md) §6). Then build against the new DESIGN.md.
- **Shared components, always** ([craft/components.md](craft/components.md)): use the project's component when one exists; make a shared one when the same thing is used in two places or more, never a copy. The summary lists what was reused, extended and created, with paths.
- Implement the approved direction in the project's stack and conventions; follow its repo rules (branches, specs, checks). Rebuild it properly rather than pasting the mockup in.
- **The note is only feedback.** An empty note is a complete approval: build the version as shown. A note says what the user wants different; everything it doesn't name stays exactly as shown.
- **The build looks and behaves exactly like the approved version.** The user approved what they saw, not an interpretation of it. Take the layout, sizes, spacing, colours, type, copy, images, 3D scenes, states and motion values from the approved version's stored HTML (`<PIVOT_URL>/api/design/mockups/<mockupId>`), not from memory or the brief's prose; reuse its assets, shaders and scripts where the stack allows. Change something visible only when:
  - the user's note asks for it;
  - the mockup has placeholder or sample content that real data replaces;
  - it leaves out a state or a width the build needs: then extend its own look.

  When the stack or the project can't do something it shows, stop and ask before building it differently. Leave out only the mockup's own page bar and reference labels, which are not part of the design.

- **Motion:** use the technology the approved brief names (motion.md §7: the project's existing tools first; CSS for standard; GSAP for advanced, with the `gsap-*` skills consulted for the API as motion.md §8 says; a library only when the approved brief names it) and the build rules in motion.md §8.
- List the references that shaped it in the PR description or the summary to the user (title + link). Code comments don't need them.
- **A 21st.dev component the user picked, with its code:**
  1. **PIVOT first:** `get_saved_component` with its 21st id (or its page). Saved: use those files, dependencies and install command, and fetch nothing from 21st. Saved with a `rejected` review: don't build it; tell the user and ask.
  2. **Not saved yet:** save 21st's original first, as §4 says, without asking. When the day's retrievals are spent (`locked: true`, or no code), don't retry: say so, rebuild the component from its preview in the project's design system, and leave the original on the list for later.

  3. **Review the code before the first edit to the project**, saved or just fetched (a saved one whose review covers the same code needs only the flags read again):
     - read every file in full and PIVOT's scan flags, and say for each flag whether it is expected for this component (a demo's image host, a `postMessage` for resizing) or not;
     - check each npm dependency with `npm view <name>@<version> name version repository scripts time --json` (read-only, nothing installed): it exists and has a repository; any `preinstall`, `install` or `postinstall` script; a name one typo away from a popular package; a version published in the last few days;
     - check the install command and the registry dependencies against the flags;
     - **compare PIVOT's preview with 21st's picture:** read the preview check in `get_saved_component` (call it again while PIVOT is still building the preview) and look at both pictures with `get_reference_images` and `which: "preview"`. On `check`, tell the user what differs and which of its reasons explains each difference (a refused image, a class with no CSS, an undefined variable), then go on: it is a warning, not a stop. A difference nothing explains is reported, not hidden. 21st's picture can be mid-animation, inside its frame or in another theme; that alone isn't a difference. An older preview with no check: say so, and rebuild it on its page in PIVOT when the user wants one;
     - **clean:** build it. **Anything you can't explain:** stop, show the user the lines and what they would do, and wait. They decide: build as is, build without that part, or drop it. Never quietly remove or rewrite the suspicious part.
     - the code is a starting point: adapt it to the project's tokens and components, and add no dependency the approved brief doesn't name.
  4. **After the build,** `save_component` again with `status: "built"`, the `project`, the `review` and, as `files`, only the support files the build needed from the project (`lib/utils.ts`, `components/ui/button.tsx`…; no `files` when there are none). Never the component as you adapted it: PIVOT keeps 21st's original and refuses another version. The `review` is `clean`, `concerns_accepted` with the user's words quoted exactly, or `rejected` (also when the user dropped it, so it isn't fetched again by mistake). Tell the user it is saved in PIVOT, with the link.

- **One of the owner's saved designs the user picked (Yours):** rebuild it exactly, don't redesign it.
  1. **Write its files:** `get_my_design` with `writeTo`, the project folder where it belongs (absolute), so every file and asset arrives byte for byte at its relative path. When it lists files that already exist with other content, nothing was written: show the owner those files and ask; never overwrite, rename or merge them on your own.
  2. **Install exactly the stored versions** (`three@0.170.0`, never `^0.170.0` or latest) and follow its install steps. A version the project already has at another number is a question for the owner, not a silent upgrade.
  3. **Change only what the new place needs:** import paths, and token names mapped to the project's tokens (its usage notes and token list say what it relies on). Keep everything else as it was saved: structure, values, timing, copy.
  4. **Compare with the original:** look at its screenshots (`get_reference_images` with its id and `which: "shots"`) next to the rebuild at the same widths, and for motion check it with `motion-qa.mjs` against what the saved code declares (motion.md §9). Report every difference you see, each with where it comes from (a token mapped to another value, a font the project lacks, a width the original never had); none is left unmentioned.

## 10. QA

- Check the result in the browser against the approved direction, at desktop and phone widths, in the states that matter (empty, error, long content, keyboard focus).
- **Against the approved version itself, layout and accessibility:**
  - Open the approved version's stored HTML (`<PIVOT_URL>/api/design/mockups/<mockupId>`, the digest you built from) and the build at the same widths with reduced motion, and compare them side by side, page by page when the version has several (its page bar). Classify each difference as below.
  - No sideways scroll at 320, 390, 768 and 1440 px.
  - Go through every control with the keyboard, dialogs and menus too, where a press is safe.
- **Motion** (standard or advanced): run motion QA as motion.md §9 says: a plan from the approved Motion block (its M-numbers), `scripts/motion-qa.mjs` against the build, then by hand what the script doesn't cover. Report each essential item as Pass, Fail or Not Verified with the report's path; the overall status is Pass only when every essential item passed. What you couldn't trigger or measure is Not Verified, never a pass; reduced motion checked by the script is browser emulation, and a real device is unverified unless the user checked it.
- Fix what is a bug. **A visible or behavioural difference from the approved version that §9 doesn't allow is a bug:** fix it, don't list it as a refinement or record it as a `deviation` to be done with it. A `deviation` is for one you can't fix, told to the user first.
- **Classify every other difference** by comparing it with the approved brief, the mockup and the approval's `direction` and `details`. A responsive adjustment can fall into any of the first three classes, so don't judge by how small it looks.

  | Difference                                                                                                                                                                    | What to do                                                                                                                                  |
  | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
  | **Refinement within the approved scope.** The approved design needs it to work: a wrap, a breakpoint, a state the mockup didn't show. It changes nothing the approval states. | List it in the implementation/QA summary. Not a `deviation`.                                                                                |
  | **Departure from an approved requirement or design detail.** Something the brief, mockup or approval states, done differently.                                                | Tell the user what differs and why, and record it with `record_design_decision` (`kind: "deviation"`). Don't quietly redefine the decision. |
  | **Material change to the approved direction, scope or behaviour.**                                                                                                            | Stop and go back to §8 for a new approval.                                                                                                  |
  | **Pre-existing or unrelated defect.**                                                                                                                                         | Report it as a separate finding and suggest a follow-up. Not a `deviation`, and not a reason to widen the scope.                            |

- **Slop check.** Every design, and Minor or Major redesign, gets one, whatever the specialist checkpoint said. Generic, templated output can pass every functional check.
  1. **Detector:** when `impeccable` is installed, run its `detect` on the changed UI files, as `specialists.md` §4 says (a resolved binary, files not URLs). It is static, local and makes no API calls. Not installed: say so, and do steps 2–3 anyway.
  2. **Checklist,** against the after screenshots and the project's `DESIGN.md`:
     - values hard-coded where a token exists;
     - more than one primary action per screen;
     - spacing off the project's scale;
     - an icon set or radius that doesn't match the rest of the project;
     - an icon drawn by the agent, or icons from two sets;
     - a default typeface (Inter, Geist, Roboto, Arial, the system stack) that the project's DESIGN.md and the brief didn't choose;
     - decorative gradients, glows, glass or shadows the design system doesn't use;
     - generic or placeholder copy;
     - copy that reads as AI-written: "it's not X, it's Y" reveals, "no X, no Y, no Z" lists, stacked superlatives, vague verbs ("unlock", "elevate", "seamless", "supercharge"), or one idea stretched over several lines;
     - a departure from the brief's **Project decisions** that the brief doesn't state;
     - everything given the same weight, so nothing leads.
  3. **Critique, for new designs and Major redesigns:** judge the after screenshots against [craft/core.md](craft/core.md) (and [craft/app.md](craft/app.md) for an app screen), and `impeccable`'s `reference/critique.md` when it is installed. As text only: never its `critique-storage write`.
  - Findings from all three follow the classes above: fix a bug, and report a refinement, a departure or a pre-existing issue as such.
- **App screens (`pivot:console`) also get** the `pivot:reviewer` agent on the build: screenshots of every screen and state at desktop and phone widths, the approved brief and version, the craft rules. In the QA report, list `pivot:console` for the brief phase and `pivot:reviewer` for the qa phase, both `consulted`, with what they found; `unavailable` when the agent couldn't run.
- **The QA audit (the `qa` role).** For a new design or a Major redesign, audit the build with [the audit skill](../audit/SKILL.md): its script on every page in scope, then its list of what nothing pressed. It needs no other skill, so it is never `unavailable` for want of one.
  - Here you are building what was approved: fix the bugs without its question. What would change the approved design is classified as above.
  - In the QA report it is `pivot:audit`, phase `qa`, run `ran (script)` (`unavailable` when the script couldn't start), with what it found and what is left. What it lists as not checked goes under **unverified**.
  - An installed skill the user chose for `qa` runs as well, through `pivot:specialist` after the slop check: its handoff folder holds the changed files' paths, the after screenshots and the detector's output (`specialists.md` §1). Further audits are optional and only add to these checks (`specialists.md` §3–§4).
  - Report functional defects and aesthetic findings separately.
  - Propose anything outside the approved scope; don't build it.
- **Report the evidence as it is.**
  - Keep apart three groups:
    - screenshots you generated;
    - the ones you actually looked at;
    - what you hand to the user.
  - Say which results come from your own checks and which from a tool's or someone else's report.
  - A check that was blocked or not run is **unverified**, never a pass.
  - Don't present a width or a state you didn't look at.
- **Record the QA** with `record_design_qa` once the checks above are done: `level` (`new` for this skill), the slop check as it really went (the detector's result or why it didn't run, the checklist's findings, the critique), the specialist ledger with run labels (the design-stage specialist and, for new designs and Major redesigns, the `pivot:audit` audit; `none` only with the user's words), and every check left **unverified**. PIVOT refuses a report with a part missing; record what you did, never what you meant to do.
- **Close the session:** when the build and its QA are finished, the QA is recorded and nothing is left for the user to decide, call `set_design_status` with `status: "done"`. It refuses `done` until a QA report is recorded after the current approval. Leave it `building`, and say why, in either case:
  - a departure waits for the user's decision;
  - you stopped for a new approval (§8).

## Save a design to My designs (only when the owner asks)

When the owner asks to keep a design ("lưu cái 3D logo này vào PIVOT", "save this hero to My designs"), made by them or by you, save it so a later session can rebuild it exactly. Never save one on your own, and never as part of another task.

**Which code it is written in.** A design that already lives in a project is saved as it is there, whatever its stack. One you write in order to keep it (the owner asks for a design or a component for My designs, with no project to fit) is **React and TypeScript with plain CSS**, so people on any stack can use it:

- colours, radii, type sizes and fonts are custom properties on one root class or `:root`, listed in `tokens`; class names carry the design's own prefix. No Tailwind, CSS-in-JS or component library: PIVOT makes the Tailwind names from the tokens;
- one file per part, the data in a file of its own and passed in as props, and a `demo.tsx` that shows it with sample data;
- no router and no data fetching: a page takes what it shows and calls back when something is pressed.

**It runs by itself.** Someone who takes the design gets a small project: `npm install`, `npm run dev`, and it is on the screen. PIVOT writes that project's `package.json`, page and settings; what it needs from you:

- a `demo` file (role `demo`) that exports the component with its sample data, and every file it imports, fonts and pictures included. Nothing is left as "from the project";
- one design is one project. Several consoles or pages of the same family are saved one by one, each with its own data and look, never in one file with a bar to switch between them.

**Parts several designs share are saved once.** Their buttons, fields, tables, dialogs and layout go into a design of kind `kit` (for example under `src/kit/`), and each design names it with `kit: "<its id>"` and leaves those files out of `files`. A design then holds its own pages, data and `theme.css` (the custom properties that give the kit its look). PIVOT joins the kit again in every copy, download and build. Changing the kit changes every design built with it: say which ones (its page lists them), and look at each again.

1. **Find every file it needs**, starting from its entry file and following its imports: the component, its demo page (an `index.html` for three.js, GSAP or plain HTML work), the CSS and token files it reads, the helpers it imports, and its non-code files (SVG, fonts, models, images). Leave out what belongs to the rest of the project (the app shell, unrelated pages). Environment files, keys and anything holding a credential are refused, so a design that needs a secret takes it from configuration, never from the code.
2. **Read the exact versions** of its npm dependencies from the lockfile (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`), or from `node_modules/<name>/package.json`; a range from `package.json` is a last resort, said as such.
3. **Write the usage notes:** where it mounts, the DOM and CSS context it needs (a sized parent, fonts, z-index, a canvas), its props or options, the tokens it relies on with their values here, and what to change when it moves to another project.
4. **Screenshots in its own browser:** desktop (1440 wide) and phone (390 wide), named so the viewport shows (`hero-desktop.png`, `hero-mobile.png`), in your scratchpad. When it moves, a short video (MP4 or WebM, a few seconds).
5. **A whole page (kind `page`) works at every width before it is kept.** `save_my_design` refuses one that wasn't checked.
   - Bundle it into a folder in your scratchpad with the project's own bundler, as an `index.html` with its script and stylesheet beside it. For React: `npx esbuild demo.tsx --bundle --jsx=automatic --loader:.woff2=dataurl --loader:.svg=dataurl --outfile=<folder>/page.js`, then an `index.html` with `<div id="root">`, `page.css` and `page.js` (a small entry file renders the demo into `#root` when the demo only exports it).
   - `node "<skill>/scripts/mockup-check.mjs" <folder>/index.html --interactive` opens it from a wide desktop to a phone. Fix what it finds in the design's own files, bundle again and check again. An error the owner accepts takes `--accept "<rule>: <reason>"`.
   - Look at the tablet and phone pictures yourself: the menu can be reached, tables and charts can be read, nothing needs a mouse.
   - Pass that `index.html` as `checkedPage`.
6. **Call `save_my_design`** with `root` (the project folder, absolute) and every file by its path: the MCP server reads them from disk, so never paste or retype code. Add `sessionId` and `mockupId` when it came out of a PIVOT design session.
7. **Read what the answer says about running alone.** PIVOT looks for missing files and starts a build in an empty folder. `NEEDS ITS SOURCE PROJECT` lists each missing file and package: find them, or move what the design uses into its own files, and save again. Only a design lifted out of a project that can't be taken apart stays that way, and the owner is told which files are missing.
8. **Tell the owner what was saved:** the list the tool returns (code files, versions, non-code files, screenshots, video), the PIVOT link, whether it runs by itself, the scan flags, and anything that failed.

A save refused with a conflict means PIVOT holds different code for that design: tell the owner, and pass `replaceCode: true` only when they ask to replace it. Give new screenshots with the new code: the design's cover follows them, unless the owner picked one, and the earlier ones are kept apart.
