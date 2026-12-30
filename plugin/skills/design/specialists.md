# Specialists

Shared by `pivot:design` and `pivot:redesign`. Their **specialist checkpoint** line is `Specialists: none — <reason>`, or `<name> — <stage> — <purpose>`. After a specialist runs, its result is reported with one of the run labels in §1.

- A "none" line (a small fix, or the user said not to use specialists) needs nothing from this file.
- Read this file before naming or using a specialist.

PIVOT runs the workflow. A specialist is another installed skill that can give advice:

- it never approves anything;
- it never stores design documents;
- it never changes code on its own.

Which **roles** run is set by the work's risk (§2, "By risk"): a new design or a Major redesign always gets the `ux` skill on the brief and the `qa` audit of the build, plus the `visual` skill for a public page and the `motion` skill for motion; a Minor redesign gets the role that owns its problem; a small fix gets none. Being installed is never the reason to run one, and a project's design system or tokens are never the reason to skip one.

**Which skill fills a role** is chosen for each design session (§0), from the kind of interface and the skills installed where you run. No skill is a default: where this file names `ui-ux-pro-max`, Taste, `animate`, `impeccable` or `copywriting`, it says what that skill suits when it is the one chosen, never that it is the one to use.

## 0. Choosing the session's skills

There is no default and no project stack: you choose the skills for each design session, and the user confirms them at the §1 options checkpoint. In order:

1. **Read the surface.** What kind of interface is it? A public marketing or landing page; a story-scrolling or cinematic page (scroll drives the story, video or 3D plays as you scroll); an app screen, dashboard, admin panel or internal tool; a mobile app screen; a single component; a document or docs page. Note its audience, how much copy it carries and its motion level ([motion.md](motion.md) §2).
2. **Take the roles the risk calls for** (§2, "By risk"): `ux`, `visual`, `motion`, `qa` and `copy`. The risk decides which roles run; this step only decides which skill fills each.
3. **Pick one installed skill per role** from the skills listed in your session (names and descriptions; Claude Code shows them to you). The best fit is the skill whose own description is written for this kind of surface and this job:
   - a skill built for this exact kind of surface outranks a general one (a skill for scroll-driven sites, for a story-scrolling page; a skill for app screens, for a dashboard);
   - a skill's own limits travel with it: one whose description is for public web pages (Taste) isn't chosen for an app screen, and one for app UI isn't chosen to give a landing page its look;
   - §2's table says what the skills PIVOT knows suit. It is a guide to those skills, not a list of defaults, and a better-fitting installed skill wins;
   - the user's and the project's own instructions win over your fit (a `CLAUDE.md` that names a skill for a kind of page, the user's words in this chat).
4. **Add an extra only for a job the roles don't cover**, with that job in a few words: a skill that builds scroll-driven pages, a 3D or video tool, a platform's own guidelines. Not a second skill for a role.
5. **Confirm each one is installed** by reading its `SKILL.md` (§1) before you name it. A skill you can't read isn't offered.
6. **Offer it at the options checkpoint** (`pivot:design` §1), except on an app screen, where it is decided: your recommended stack, by what each choice adds to the page, one line per role (and extra) with the reason tied to the surface, plus one or two alternatives that really differ (another `visual` skill, a lighter set), and Other. When nothing installed fits a role, offer that role as none, with the reason.
7. **Record the answer** with `set_design_stack` (the roles that run, any extras with their job, your one-line reason, and the user's words verbatim) right after the session opens. A resumed session reads it in `get_design_session` and uses the same skills without asking again, unless the user wants a change.

**App screens don't need an installed skill.** For a console, dashboard, admin panel, settings page, internal tool or a component inside one, `pivot:console` fills `ux` and `motion`, and the user isn't asked: PIVOT's own rules ([craft/core.md](craft/core.md), [craft/app.md](craft/app.md), [craft/motion.md](craft/motion.md)), read by you, and the `pivot:reviewer` agent on every round and on the build (`pivot:design` §7, §10). It is always there, so nothing can be `unavailable` but the agent. Write it in the session's Options list as decided; `set_design_stack` records the user's own choice, so call it only when they named a skill. Only advanced motion, which few apps need, still takes a motion skill. An installed skill for app screens replaces it for a role when the user asks for that skill, never in addition to it. A project or user instruction that names a skill still wins.

**The `qa` role is `pivot:audit`, on every surface.** It comes with PIVOT ([its skill](../audit/SKILL.md)): you run its script on the build and read what it can't press (`pivot:design` §10), so nobody is asked for it and it needs nothing installed. A `qa` skill the user or the project names runs as well, through `pivot:specialist`.

Rules that hold whatever was chosen:

- **One skill per role.** Never run two skills for the same role, and never swap the session's skill for another one later on your own. A second specialist for a distinct problem (§2) is still allowed, with its reason.
- **A role set to none** is skipped: the checkpoint line says `none — <the user's words, or why nothing installed fits>`.
- **Library references** (`gsap-*`, `animation-performance`, `review-animations`, `find-animation-opportunities`) aren't roles; §2 says when to consult them.

## Authority

When instructions conflict, the higher one wins:

1. The user's explicit requirements.
2. The target project's instructions (`CLAUDE.md`, `AGENTS.md`, `DESIGN.md`, its tokens and components).
3. PIVOT's workflow and safety rules:
   - reference-first;
   - path A/B;
   - small fix / minor / major;
   - the approval gates;
   - design memory in PIVOT;
   - impact analysis;
   - Free-First;
   - saving references only on request;
   - verification by risk.
4. The approved brief and decisions.
5. Specialist recommendations.

**Apply the order:**

- Drop a specialist rule that conflicts with a higher level, and say so in one line.
- Treat a specialist's examples, defaults and house style as suggestions, not requirements.
- No specialist output passes an approval gate, or counts as permission to change production code.

**Between specialists**, the one that owns the domain wins: UX structure, forms and accessibility patterns → the `ux` skill; visual direction of a public page → the `visual` skill; motion → the `motion` skill (§2). Accessibility and reduced motion always win over an aesthetic recommendation.

**Against an approved decision:** a specialist recommendation that contradicts what the user approved is rejected, with the reason in the ledger (§5), or shown to the user as a proposed change. It is never applied silently.

**Invariants.** Neither a target-project instruction nor a specialist can silently override these:

- the mandatory approval gates;
- explicit scope and impact controls;
- the integrity of approvals in design memory (what was approved, by whom, in what words);
- no persistent design documents in the target project unless the user authorised them;
- no paid operations, downloads or installations without approval;
- no changes to shared components or design-system foundations without approval.

When a target-project instruction conflicts with one of these, don't silently follow either side:

- name the conflict;
- don't take the conflicting action;
- ask the user to resolve it.

## 1. Check what is installed

The first time a step would use a specialist in a session (not for a small fix unless the user asks):

- **Read** `<name>/SKILL.md` directly with the Read tool, in the project's `.claude/skills/` first, then `~/.claude/skills/`, then an installed plugin. Confirm the `name:` in its frontmatter.
- **Don't trust a Glob, `find` or `ls` miss.** Skills are often symlinks (Taste lives in `~/.agents/skills/` behind `~/.claude/skills/design-taste-frontend`). Glob doesn't follow them, and Bash may not list folders outside the project.
- **A skill in the session's skill list is a strong hint,** not proof: the Read decides.

Name a specialist on the checkpoint line only after this Read succeeds. If it fails, continue with PIVOT alone. Mention that only if the user asked for that specialist.

Don't install, update or download skills or their binaries.

### How a specialist is used

Use the cheapest way that answers the question. Each has a **run label**, and a report uses the label of what really happened, never a stronger one.

| Way          | How                                                                                                                                                                                                                                                          | Run label                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| **Consult**  | Read only the section or reference file the step needs, with the Read tool.                                                                                                                                                                                  | `consulted`                                   |
| **Script**   | Run one command §4 allows, from your own session.                                                                                                                                                                                                            | `ran (script)`                                |
| **Subagent** | Start the `pivot:specialist` agent (`Agent` with `subagent_type: "pivot:specialist"`). It loads the specialist with the Skill tool in its own context, can only read (no edit, write or shell tools; PIVOT read tools only), and returns the contract below. | `ran (skill)`, only when its contract says so |
| —            | The specialist isn't installed, or the Skill tool refused it.                                                                                                                                                                                                | `unavailable`                                 |

- **Never invoke a specialist with the Skill tool in your own session.** It runs the specialist's whole workflow there (draws, setup, gates) and takes over the turn. Its full advice comes only through `pivot:specialist`.
- **Skills that can't be model-invoked** (`review-animations`, `prototype`) are only ever consulted.
- **When `pivot:specialist` isn't available** ("Agent type not found": the pivot plugin was installed or updated after the session started, since agents load when a session starts):
  - consult or run a script instead, and label it so;
  - never use a general-purpose or other agent in its place;
  - never start another Claude process (`claude -p`).
- **A specialist that is `unavailable`** (not installed, or refused by the Skill tool) is skipped and reported as such. Nothing stands in for it: no other agent, no other Claude process, no invented advice.
- **One run per specialist per phase.** A specialist already in the brief's Specialists ledger (§5) isn't run again for the same phase, after a resume included.

**What to give `pivot:specialist`:** the specialist's exact name, the phase, the one question it should answer, and a **handoff folder** in your scratchpad (never in the target project):

- `brief.md`: the current brief;
- `system.md`: at most 60 lines on the target's tokens, type, components and rules;
- `refs.md`: the chosen references with what you inspected and their Take / Leave;
- the paths of the mockup files, when it reviews mockups;
- a PIVOT session id when it needs the saved decisions. It may fetch at most two reference images and never searches the library.

**The contract it returns** (about 400 words is a soft budget, not a limit: real specialists have come back at 470–520):

```
Specialist: <name> · phase: <brief|mockups|build|qa> · run: <ran (skill) | consulted | unavailable>
Why: <the question it answered>
Input: <handoff files and PIVOT ids used>
Recommendations: <1–5 numbered, each actionable>
Constraints: <rules it relied on>
Conflicts: <with the brief, an approved decision or the design system, or none>
Verify: <how QA checks each recommendation>
Outcome (orchestrator): pending
```

If a contract is long, you may summarise it, but keep every recommendation, constraint, conflict and verification item. You fill in the outcome: `adopted`, `partially adopted`, `rejected` or `not applicable`, with the reason (Authority above decides conflicts). A contract is advice: it never approves anything, and only you change files, inside the approved scope.

## 2. Who does what

| Specialist                                   | Use it for                                                                                                                                                                                                                                                                                                                                                        | Not for                                                                                                                                                                                                                                                   |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui-ux-pro-max`                              | UX patterns, information hierarchy, layout, forms, navigation, tables and charts, accessibility, stack notes. Suits app screens and dashboards as well as sites                                                                                                                                                                                                   | Generating a replacement design system for a project that has one                                                                                                                                                                                         |
| `design-taste-frontend` (Taste Skill v2)     | **Public-facing web pages** (landing, marketing, product, portfolio, hero): reading the brief, aesthetic direction, composition, copy discipline, redesign analysis, anti-slop checks, critique of screenshots                                                                                                                                                    | Dashboards, admin, settings or other app screens by default: its own description excludes them (an explicit request follows the steps below). Never substitute another Taste variant (`-v1`, `-v2-experimental`, `gpt-taste`…) for the one the user chose |
| `impeccable`                                 | Technical UI audit (accessibility, performance, theming, responsive, implementation integrity) with its bundled detector. Suits app UI and pages                                                                                                                                                                                                                  | Building, re-theming, or writing product or design documents                                                                                                                                                                                              |
| `animate`                                    | Motion decisions when the motion level is standard or advanced ([motion.md](motion.md)): whether something should move, its purpose, properties, curve and duration, interruption, exit and reduced motion. Advice through `pivot:specialist`                                                                                                                     | Writing the animation code: only you build, after approval                                                                                                                                                                                                |
| `find-animation-opportunities`               | Which motion earns its place and which to reject, for an existing UI or a brief that adds motion. Read-only                                                                                                                                                                                                                                                       | Adding motion the request didn't ask for                                                                                                                                                                                                                  |
| `copywriting`                                | Copy rules on the brief (headline, CTA and first-screen patterns from the references, voice, words to avoid), and a review of the built page's text for AI-sounding phrasing and the brief's rules                                                                                                                                                                | App screens whose text is labels and short UI strings; writing final marketing copy the user didn't ask for                                                                                                                                               |
| `scroll-craft`                               | Story-scrolling and scroll-driven pages (scroll as the timeline, video or 3D scrubbed by scroll, a layered hero), as an **extra**: consulted on the brief for the page's grammar, feeling curve and signature move, then followed at build with its engine and its scroll verification, inside the approved direction                                             | App screens and documents; generating images or video through kie.ai without the user's yes for the cost (paid, see Invariants)                                                                                                                           |
| `animation-performance`, `review-animations` | QA of motion that was built: frame budget and composite-only properties; the review standards. `review-animations` is consult-only                                                                                                                                                                                                                                | Design-stage choices                                                                                                                                                                                                                                      |
| `gsap-*`                                     | Advanced motion built with GSAP (motion.md §7), consulted as API references: at build, `gsap-core` plus the stack's (`gsap-react`, `gsap-frameworks`) and the features' (`gsap-scrolltrigger`, `gsap-timeline`, `gsap-plugins`, `gsap-utils`) skills; at QA, `gsap-performance`. Read only the ones the build uses; they don't count toward the specialist limits | Deciding what should move or how it feels (that is `animate`); installing GSAP before the approved brief names it                                                                                                                                         |

**Interface type comes first:**

- A public page may use a visual skill written for public pages, such as Taste.
- An app screen, dashboard, admin panel or internal tool doesn't get one: its `visual` role, when it runs, needs a skill written for app UI, or none.
- **If the user explicitly asks for Taste (or another public-page skill) on one of these:**
  1. Explain that the installed skill's rules are written for public-facing websites.
  2. Name the likely conflicts, for example its minimum number of pictures, required motion layer, one focal point per screen, and bans on thin rules, shadows, glass and small labels against a dense data UI.
  3. Ask for explicit confirmation before applying it.
  4. If confirmed, apply only the compatible guidance, keeping the project's tokens, the approved direction and PIVOT's gates.
- Never substitute another Taste variant on your own; the user may choose one at the options checkpoint, and then it is the `visual` skill.

**By risk** (required roles; being installed is never a reason to add a specialist, and a design system is never a reason to skip one):

- **Small fix:** none by default. Use one only if the user asks.
- **Minor:** one design-stage specialist, the role that owns the problem:
  - the `visual` skill for visual refinement of a public page;
  - the `ux` skill when the problem is UX, or on any app screen.

  A second is allowed only for a distinct, justified problem the first can't cover (e.g. the `visual` skill for the type, plus the `ux` skill for a form's error pattern). Say why in one line.

- **Major, or a new design:**
  - the `ux` skill on the brief, always (structure, hierarchy, patterns, states);
  - plus the `visual` skill for the visual direction of a public web page;
  - plus the `motion` skill when the motion level is standard or advanced;
  - plus the `copy` skill when the surface carries copy (`pivot:design`'s "When a surface carries copy"): it reads the brief, the references' headlines, CTAs and first screens, and the project's own copy, and returns the rules for the brief's **Copy** line. It writes no final copy the user didn't ask for, and real copy from the user or the project wins.

  No two may do the same job.

- **"None"** at Minor, Major or for a new design only when the user said not to use specialists: quote their words on the checkpoint line.
- **QA:** every new design and Minor or Major redesign gets the **slop check** (`pivot:design` §10). It runs whatever was chosen above:
  - `impeccable detect` when installed;
  - a checklist against `DESIGN.md`;
  - for new designs and Major work, a text critique against PIVOT's craft rules, and `impeccable`'s `reference/critique.md` when installed.

  New designs and Major redesigns also get the **`pivot:audit` audit of the build** (§0). A `qa` skill the user chose adds its own through `pivot:specialist` (`impeccable`: its `reference/audit.md` criteria), on the changed files, the after screenshots and the detector's output. A further audit (Taste's `lint.mjs`/`inspect.mjs` on a public page) may be added at the Minor and Major levels. QA audits don't count toward the design-stage defaults.

  When the `copy` skill ran on the brief, it also **reviews the built page's text** through `pivot:specialist` (the after screenshots and the changed files' strings) against the brief's **Copy** line and the slop checklist's copy check. Its findings are copy findings: a fix within the approved copy rules is a refinement; new copy the approval didn't cover is proposed, not built.

- **A required specialist that can't run** (not installed, refused by the Skill tool, or `pivot:specialist` isn't in the session) is reported as `unavailable` (or `consulted` when you read its files instead). It doesn't block the work, and nothing stands in for it.

**By cost:** prefer reading a reference file, then a single read-only command, then a `pivot:specialist` run, and only then a script that renders pages. A motion specialist counts toward the same limits as the others.

## 3. Where each one helps

These notes apply when the session's skills include the one named.

- **Understand and brief:**
  - Taste §1 "Read the brief and the project" (what is real, what imagery exists) and §2 "Write the argument" (sections as claims), for public pages.
  - `ui-ux-pro-max` searches for the surface's patterns.
  - Neither replaces the project's design system.
- **References:**
  - PIVOT references stay the evidence; a specialist's library sites and photos are not references.
  - Use Taste's laws (type, space, colour, imagery) or `ui-ux-pro-max` rules as criteria to compare composition, hierarchy, density and rhythm.
- **Mockups:**
  - Taste may shape the directions: composition, type scale, spacing, imagery and motion, mapped onto the project's palette and type.
  - Its direction sheet is a proposal for the user to approve. Its own "adopt it, do not blend" rule doesn't override the brief.
  - Use `ui-ux-pro-max` for layout patterns.
- **Build:** apply guidance only inside the approved direction, with the project's tokens, components, behaviour and scope.
- **QA:**
  - Run the `impeccable` audit or Taste's `lint.mjs`/`inspect.mjs` (public pages) as allowed below.
  - Report **functional defects** and **aesthetic findings** separately.
  - Don't implement suggestions outside the approved scope; propose them.

## 4. Safe execution

These checks were made on 2026-11-02 against the installed `impeccable` 4.8.0 (bundled engine 0.1.18), Taste v2 from `Leonxlnx/taste-skill` (installed 2026-10-18) and `ui-ux-pro-max`. If a version has changed, re-read what a command writes and fetches before running it.

**Never, unless the user asks:**

- install a dependency;
- download a binary;
- do anything paid or credit-consuming;
- download external assets;
- leave persistent specialist output in the target project;
- replace design-system files;
- let a specialist command edit production code.

If no safe way remains, skip the specialist.

| Specialist              | Allowed                                                                                                                                                                                                                                                  | Ask first                                                                                                                                                                                                                                                            | Don't                                                                                                                                                                                                                                         |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui-ux-pro-max`         | Read its Quick Reference. `python3 <skill>/scripts/search.py "<2–5 words>" --domain <ux\|typography\|color\|chart\|landing\|product\|style> [--stack <stack>]`: reads local data, writes nothing, no network. Without `python3`, use the Quick Reference | `--design-system` for a project with no design system yet, as advice only                                                                                                                                                                                            | `--persist`, `--output-dir`, `--force` (they write `design-system/` into the project); a generated system replacing the project's own                                                                                                         |
| `design-taste-frontend` | Read `SKILL.md` and `references/*.md`. `node <skill>/scripts/lint.mjs <files>`: reads source, prints, no network. `draw.mjs` and `inspect.mjs` with the scratchpad layout below                                                                          | `inspect.mjs` when the page loads remote resources (see Network); `assets.mjs` (searches open collections over the network; `--get` downloads into the project); using the `picsum.photos` photos a direction sheet lists; any `.taste-skill/` folder in the project | Its house rules as requirements where the project or brief differ (no glass, no shadows, no gradients, a minimum number of pictures, a required motion layer with a count of moving elements, a plain nav bar): use `--allow` for those rules |
| `impeccable`            | Read `reference/audit.md` (and `critique.md` for its criteria). `detect` with a resolved binary, as below. It writes nothing in the project                                                                                                              | A binary that needs a download (case 3 below); `detect` on a URL or page that loads remote resources (see Network)                                                                                                                                                   | `polish`, `init`, `document`, `extract`, `hooks`, `live`, `shape`, `generate`, critique's `critique-storage write`; anything that edits code or writes `PRODUCT.md`, `DESIGN.md` or `.impeccable/` in the project                             |

**Placeholders:**

- `<skill>` is the folder that holds the specialist's `SKILL.md`; a symlinked path works.
- `<scratchpad>` is your scratch directory. Use its **absolute** path, and never put it inside the target project.

**Taste's scratchpad layout** (checked against the scripts):

- Draw:
  `TASTE_SKILL_HISTORY=<scratchpad>/taste/history.json node <skill>/scripts/draw.mjs … --keep palette,type --out <scratchpad>/taste`
  It writes `direction.json` to `--out`, and its history to `TASTE_SKILL_HISTORY` instead of `~/.taste-skill/`.
- Inspect:
  `node <skill>/scripts/inspect.mjs <url|file> --out <scratchpad>/taste/inspect [--widths …] [--allow …]`
  It writes screenshots and `report.json` only to `--out`, and needs Node 22+ and a local Chrome, Edge or Chromium. It reads the direction's allowances from `<out>/../direction.json`, which is `<scratchpad>/taste/direction.json` in this layout.
- The `.taste-skill/direction.json` check comes first. `inspect.mjs` first looks for `.taste-skill/direction.json` in the **current directory**. If the project already has one, run `inspect.mjs` from a directory without it, so the project's own file isn't used.

**`impeccable`'s binary.** The launcher `<skill>/scripts/impeccable` falls back to a download, so resolve the binary yourself and call it directly. The required version is in `<skill>/scripts/VERSION`.

1. **Bundled:** `<skill>/scripts/bin/<os>-<arch>/impeccable` (e.g. `darwin-arm64`).
2. **Cached:** `~/.impeccable/bin/<VERSION>/impeccable` (the launcher verifies it against `engine-checksums.txt`). An unversioned `~/.impeccable/bin/impeccable` or an `impeccable` on `PATH` counts only if it reports the required version.
3. **Missing or incompatible:** anything else. Ask before any download or installation; never run the launcher in this case.

**Verifying a candidate:**

- Run `<candidate> engine-probe`: a quick handshake that prints `impeccable-engine <version>`.
- Use cases 1 and 2 only when the version matches.
- Don't decide from a Glob or `ls` alone, since the skill may be a symlink.
- An outdated cache (e.g. `~/.impeccable/bin/0.1.15/`) says nothing about whether a matching bundled binary exists.

Then run:

`DO_NOT_TRACK=1 IMPECCABLE_NO_TELEMETRY=1 IMPECCABLE_NO_UPDATE_CHECK=1 <resolved binary> detect --json <files|url> [--viewport 390x844]`

**Network**, kept apart, because no single switch covers it all:

- **Telemetry:** `impeccable` reports anonymous usage for its design "roll" commands, which PIVOT doesn't use. `DO_NOT_TRACK=1` and `IMPECCABLE_NO_TELEMETRY=1` turn it off. The other specialists have none that we found.
- **Version and update checks:** `impeccable` checks for a newer release, at most about once a day, and records it in `~/.impeccable/update-check.json`.
  - `IMPECCABLE_NO_UPDATE_CHECK=1` exists in its binary, but its effect wasn't verified.
  - Assume the check may still happen.
- **Requests made by the inspected page:** `inspect.mjs` and `detect` on a URL open a real browser, and the page itself may fetch fonts, scripts, images or analytics from other hosts. None of the flags above stops this.
  - Before running either, check what the page loads (its `<link>`, `<script>`, `<img>` and `@font-face` sources).
  - If the task or project doesn't permit loading those remote resources, ask first.
  - Prefer a static check (`lint.mjs`, `detect` on files) when that answers the question.
- **External asset downloads:** `assets.mjs` searches open collections and `--get` downloads into the project; `picsum.photos` links on a direction sheet fetch photos. These run only with the user's permission, and never automatically.

None of the environment variables above disables all network traffic. If the session already isolates the network (for example a sandboxed Bash with a network allowlist), prefer it for browser-based checks. Don't add dependencies just to isolate.

## 5. Design memory

Record a specialist's influence only when it **materially** shaped the direction or the QA outcome. Use the existing session, not a separate one.

- **In the brief:** a short "Specialists" list (the ledger), one line per specialist and phase: `<name> — <phase> — <run label> — <outcome>: <what it recommended, and why that outcome>`. Accepted guidance becomes part of the brief itself. The full contract stays in the conversation; it isn't saved.
- **At approval:** add the specialist note to `details` of the `approval` (or `change`) decision **next to** anything already required there.
  - For a Minor redesign the user authorised up front, the user's exact words stay in `details`, unchanged.
  - The specialist note follows them: the specialist, its recommendation, and whether it was accepted or modified. Never replace or paraphrase the authorisation.
- **Small fix with a specialist the user asked for:**
  - no design session;
  - name the specialist and what it contributed in the final summary;
  - the small fix's scope and checks stay as they are.
- **QA findings** are classified as `pivot:design` §10 says.
  - A `deviation` is recorded only for a departure from an approved requirement or design detail.
  - Pre-existing defects, unrelated accessibility findings and out-of-scope issues are not deviations: report them separately as findings and recommend follow-up work.
  - Never widen the implementation to fix them without approval.

Nothing goes into the target project.
