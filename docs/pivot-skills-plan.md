# PIVOT's own design skills, and mockups checked before the owner sees them

Proposed and approved on 2026-12-27, with the three decisions at the end. Each phase still stops for the owner's go-ahead, with its numbers. The owner's direction: app and console screens first, and an agent fixes its own mockup before it sends it, even if that takes a few minutes longer.

## Why

The owner still corrects details one by one. What the design sessions in the owner's PIVOT show (read on 2026-12-27; 87 sessions, 83 with mockups, 227 rounds):

| Finding                                                                                | Number                       |
| -------------------------------------------------------------------------------------- | ---------------------------- |
| Feedback about finish: alignment, spacing, stray borders, uneven radius, missing hover | 17 of 40                     |
| Feedback about taste and effects                                                       | 13 of 40                     |
| Feedback about flow: a missing state, control or way back                              | 10 of 40                     |
| Rounds spent in the 7 hardest sessions                                                 | 99 of 227 (44%)              |
| Sessions with a single round                                                           | 44 of 83 (53%)               |
| References with the Admin page type, against Landing page                              | 1 against 16 (36 references) |
| Proposed references that came from the library                                         | 95 of 336 (28%)              |
| Words in PIVOT's own skill files, before any third-party skill                         | about 27,000                 |

The feedback was sorted by hand, one main topic each. Corrections given in the chat are not counted, so the real number is higher.

Causes:

1. **The finish is checked too late.** The slop check and the `qa` audit run after the build (SKILL.md §10). Before the mockups are shown, the skill only says to look at each version (§7).
2. **App screens have nobody who owns the look.** The usual stack for them is a UX skill and a QA skill, with no visual one.
3. **Corrections don't become rules.** A new session reads at most three earlier ones, and only their approved direction.
4. **References don't match the work**, and a brief names whole pages, not the table, sidebar or form each part follows.
5. **The result depends on which third-party skills are installed**, and on instructions so long that steps get missed.

## Principles

- **Measure what can be measured, and look at the rest.** A script finds a 3px misalignment every time; a rule in a long document doesn't.
- **Reminders live in tool results**, not only in the skill. That is what fixed the forgotten watcher (#199) and the missing tweaks (#203).
- **Short beats complete.** A rule gets in only when it answers feedback the owner really gave, or can be checked.
- **PIVOT's gates don't change:** nothing is built before the owner approves, and the project's DESIGN.md outranks every rule here.

## Phase 1: a check before the mockups are shown

New `plugin/skills/design/scripts/mockup-check.mjs`. It opens each version in the browser PIVOT already installs, with the network gate `motion-qa.mjs` uses, at desktop, tablet and phone widths, on every page of a multi-page version.

| It measures     | Error                                                                             | Warning                                                      |
| --------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| **Alignment**   | siblings in a row or column 1–4px off a shared edge or centre                     | a page's blocks start on more than two left edges            |
| **Spacing**     | text or an icon touching its container's edge; uneven gaps between equal siblings | a gap off the project's scale                                |
| **Consistency** | the same kind of control with different radius, height or border on one screen    | more than one icon stroke or size in the same role           |
| **Fit**         | sideways scroll, clipped or overlapping text                                      | a label wrapping in a button, tab or table header            |
| **Borders**     | two borders or a border and an inset line on the same edge                        | a bordered box directly inside a bordered box                |
| **States**      | an interactive element with no hover or no visible focus style                    | a menu trigger whose open state is drawn nowhere             |
| **Reading**     | text contrast under 4.5:1 (3:1 for large text)                                    | touch targets under 24px (error) or 44px (warning) on phones |

- **The loop:** check, fix, check again, at most three passes, before `save_design_mockups`. An error may stay only with a one-line reason, which the owner sees.
- **Then a look:** the script writes screenshots and crops of the busiest areas. The agent compares them with the brief and the references, and fixes what looks wrong.
- **It can't be forgotten:** the report is written beside the mockup with the file's hash. `save_design_mockups` reads it, and refuses a version with no report or with unexplained errors. If the browser can't run, the version is saved and marked "not checked".
- **No database change and no UI change.** The result goes in the message that asks for approval.

**Proof first.** Before it is wired in, the script runs on the first-round mockups of past console sessions, and its findings are compared with what the owner then corrected. It goes in only if it finds at least 60% of the measurable corrections, with at most two false errors per version. Otherwise the rules are revised, and the owner sees the numbers.

## Phase 2: PIVOT's own rules, app and console first

Files inside the plugin, read by `pivot:design` and `pivot:redesign`:

| File               | Holds                                                                                                                             | Size, at most |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `craft/core.md`    | hierarchy, spacing, type, colour, states, words: what holds for every surface                                                     | 1,050 words   |
| `craft/app.md`     | shells and navigation, tables, filters, forms, dialogs and drawers, dashboards and charts, empty, loading and error states, roles | 1,500 words   |
| `craft/landing.md` | later, after app screens are proven                                                                                               | 1,500 words   |
| `craft/story.md`   | later: scroll-driven and 3D pages                                                                                                 | 1,500 words   |

- **A screen contract in the brief** answers the flow feedback. For each screen: who uses it and what each role sees, every control and what it does, every state, and the way back. The mockup must show each line, or say why not.
- **A second pair of eyes:** a read-only `pivot:reviewer` agent gets the screenshots, the brief and `craft/*.md`, not the conversation, and returns at most eight findings. One run per round, before the save.
- **Third-party skills become optional.** App screens need none. The user can still add one at the options checkpoint, and `impeccable` or `ui-ux-pro-max` never block the work when missing. Landing and story pages keep today's choice until their own files are proven.
- **The skill gets shorter:** SKILL.md from about 11,600 words to 6,000 or fewer, and `specialists.md` from 4,200 to 1,200, by moving rare steps to files read only when needed. No gate is removed.

### What is taken from other skills

Rules are chosen, reconciled and written in PIVOT's words, not pasted. Licences as GitHub reports them on 2026-12-27; the exact file and commit are checked again when something is taken:

| Source                                 | Licence    | What is worth taking                                             |
| -------------------------------------- | ---------- | ---------------------------------------------------------------- |
| `pbakaus/impeccable`                   | Apache 2.0 | its guidance for working screens, its verification floor         |
| `nextlevelbuilder/ui-ux-pro-max-skill` | MIT        | forms and feedback, navigation, accessibility and charts         |
| `emilkowalski/skill`                   | MIT        | how buttons, popovers and tooltips respond                       |
| `Leonxlnx/taste-skill`                 | MIT        | the approach of measuring a page in a real browser (its `probe`) |
| `nateherkai/scroll-craft`              | MIT        | later, for story pages                                           |

A `plugin/THIRD_PARTY_NOTICES.md` names each source with its licence text, commit and what was adapted, and marks changed files as Apache 2.0 asks. Anything whose licence isn't clear is left out.

**Proof first.** Three or four past console briefs are designed again twice, with today's skills and with PIVOT's, in a scratch PIVOT. The owner compares them without being told which is which. PIVOT's rules become the default only if they win or tie on most, with fewer corrections. The briefs and results stay in PIVOT, not in this public repository.

## Phase 2b: one skill per job, and skills that combine them

Decided with the owner on 2026-12-27. Instead of one hidden set of rules, each job becomes a skill the owner can call, and the skills for a kind of site put them together. A rule is written once, in a shared file; skills point to it.

### The pieces

| Layer        | What                                                                           | Which                                                                                       |
| ------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| **Rules**    | shared files, one subject each, never called directly                          | `craft/core.md`, `motion.md`, `app.md`, later `landing.md`, `shop.md`                       |
| **By job**   | small skills for a screen that exists, in code or as a mockup                  | `pivot:review`, `pivot:animate`, `pivot:polish`, `pivot:flow`                               |
| **By kind**  | what a kind of site needs; runs the whole design workflow with the right rules | `pivot:console`, `pivot:landing`, `pivot:shop`, `pivot:app` (a small app for its end users) |
| **Styles**   | how it looks and feels; combine with a kind                                    | story scroll, minimal product, colourful gradients, editorial, playful 3D                   |
| **Workflow** | references, brief, mockups, approval, build, QA: written once                  | `pivot:design`, `pivot:redesign`                                                            |

**Story scroll is a style, not a kind of site** (the owner's point): a landing page or a shop can both use it.

### How they behave

- **A job skill reports, then asks.** It looks at the screen, lists at most ten findings by weight, each with its fix, and asks: fix all, some, or none. Then it fixes the code, checks again and shows before and after. No design session for small work. A finding that needs another layout or flow is handed to `pivot:redesign`, with its approval.
- **On a running app it only looks.** It may hover and focus, never press a control that could change data. Screens behind a sign-in are measured in the browser the user is signed in to.
- **`pivot:review` is the wide one;** the others go deep on one subject. It says which of them would help most.
- **A kind can be called, or found.** `/pivot:landing` names it; `pivot:design` recognises the kind and uses the same skill.
- **A style per mockup.** For a landing page or a shop, the first round has two or three versions, each in a different style that suits the product, unless the owner names one. A console doesn't take a style: it follows the project's DESIGN.md.
- **Claude may start a job skill from plain words** ("the motion feels stiff"). Descriptions are loaded in every session, so each stays under 60 words and says when not to use it.

### Waves

Each wave ends with a comparison like Phase 2's and its own release.

1. `review`, `animate`, `polish`, `flow` and `console`. The rules for these exist; this wave turns them into skills, and teaches the check to measure a running page as well as a file.
2. `landing` with the five styles, story scroll first.
3. `shop` and `app`.

Shortening `SKILL.md` and measuring tokens come after wave 1, once its quality is proven.

## Phase 3: corrections become project rules

- When the owner makes the same kind of correction twice in a project, or says "always" or "never", the agent proposes one rule in a sentence, with the feedback it comes from.
- The owner accepts, edits or drops it, in the chat or in PIVOT. Nothing becomes a rule by itself.
- Active rules come back with `get_design_session` for that project. The reviewer checks them, and so does the script when they can be measured.
- A rule about the visual system is offered for the project's DESIGN.md instead. Where the two disagree, DESIGN.md wins.
- Needs one new table (an added migration, nothing changed or removed) and a small list on the project's page, which goes through the design workflow.

## Phase 4: references by part

- The brief maps each main part of a screen (navigation, table, filters, form, detail panel) to one reference, with what it takes and real measures from its style.
- `propose_references` for an app screen covers the parts, library first.
- A list of the parts the library lacks, and 10–15 console references proposed to fill them. The owner picks; nothing is saved without it.

## How we'll know it works

Measured on the next 10 console sessions after Phase 2. The baseline covers every kind of surface.

| Measure                                     | Baseline       | Target      |
| ------------------------------------------- | -------------- | ----------- |
| Feedback about finish                       | 17 of 40 (43%) | 15% or less |
| Sessions with a single round                | 44 of 83 (53%) | 70% or more |
| Time the check adds to a version            | —              | 3 minutes   |
| Third-party skills needed for an app screen | usually 2      | 0           |

Taste (13 of 40) improves least from this plan: Phases 3 and 4 help, but the owner's eye still decides.

## Order and releases

One branch and one PR per phase. Phases 1 and 2 change the plugin only; Phase 3 changes the npm package too. Each phase stops for the owner's go-ahead, with its numbers.

## Decisions, approved by the owner on 2026-12-27

1. An unchecked version, or one with unexplained errors, is **refused** by `save_design_mockups`. The alternative is a warning, which agents have ignored before.
2. App screens use **no third-party skill by default** once Phase 2 passes its comparison.
3. Phase 3 may add **one new table**.
