# Skill stack: choose which installed skills the design workflow uses

> **Superseded on 2026-12-15.** The owner decided Claude should choose the skills for each design session from the kind of interface and what is installed, with no default or project stack. Settings › Design stack, the skill sync and labels, `/pivot:skills` and the `design_skills` / `design_stacks` tables were removed; only a session's recorded choice (`set_design_stack`) stays. See SPEC §23 and `plugin/skills/design/specialists.md` §0. This file is kept as the record of what was built on 2026-12-07.

Proposed on 2026-12-07; waiting for the owner's approval. Nothing is built yet.

## Why

The owner installs more design skills than the workflow knows about. `plugin/skills/design/specialists.md` names its specialists by hand (`ui-ux-pro-max`, `design-taste-frontend`, `animate`, `impeccable`), so an agent running `pivot:design` or `pivot:redesign` never uses another skill the owner installed and would rather use (`frontend-design`, `high-end-visual-design`, `emil-design-eng`…), and has no way to know which one the owner prefers for a job.

## The owner's decisions (2026-12-07)

- **Levels:** a default stack in Settings, an override per project (`targetProject`), and a choice per design session at the options checkpoint. Session > project > default > the built-in defaults of `specialists.md`.
- **Classification:** PIVOT classifies the skills it recognises by rule. The rest are classified once by Claude Code through a new plugin skill, `/pivot:skills`, run by the owner when they install new skills and want them synced. The owner can change any role by hand in PIVOT.
- **Roles:** four, one skill each. Library references (`gsap-*`) stay outside the stack and keep following the motion technology, as `motion.md` §7 says today.

## Roles

| Role     | Job in the workflow                                                                | Built-in default        | Stage          |
| -------- | ---------------------------------------------------------------------------------- | ----------------------- | -------------- |
| `ux`     | UX structure, hierarchy, patterns, forms, states, accessibility patterns           | `ui-ux-pro-max`         | brief          |
| `visual` | Visual direction and building a look from scratch (composition, type, imagery)     | `design-taste-frontend` | brief, mockups |
| `motion` | Motion decisions when the motion level is standard or advanced                     | `animate`               | brief, mockups |
| `qa`     | The technical audit at QA (accessibility, performance, responsive, implementation) | `impeccable`            | qa             |

Every skill also gets one of two non-stack labels when it doesn't fill a role: `reference` (library or API docs such as `gsap-*`, consulted by the workflows that already name them) or `other` (not a design skill: SEO, marketing, Jira…). A skill has exactly one label. **A stack holds at most one skill per role**, enforced by the schema, the API and the UI; a role may also be set to **none** (the workflow then skips it and says so on the checkpoint line).

What doesn't change: the risk rules (which roles run for a small fix, a Minor or a Major change), the authority order, the run labels, `pivot:specialist` as the only way a specialist runs, and the slop check. The stack only decides **which skill** fills a role that the risk rules call for. A role-specific limit stays with the skill it was written for: the public-pages-only rule follows the `visual` skill when that skill's own description says so (Taste does), not the role.

## Discovery and sync

- **Global and plugin skills** (`~/.claude/skills`, followed through symlinks, and installed plugins): PIVOT scans them with the scanner Skills already uses (`scanDiskSkills` in `packages/core/src/skills.ts`), read-only. It reads only each skill's name, description, path and SKILL.md hash. Nothing is written to disk and the frozen Skills section is not extended.
- **Project skills** (`<project>/.claude/skills`): PIVOT doesn't know where a project lives, so `/pivot:skills`, run inside that project, reports them (name, description, hash) with the project name.
- **When:** a **Sync skills** button in Settings, and `/pivot:skills`. Never on a timer. A sync adds new skills, updates a changed one's description and hash, and marks a skill that disappeared as `missing` (kept, so a stack that names it can say so instead of silently changing).
- **Classification rules** live in `packages/core` as a list of known names and families (`design-taste-frontend*`, `gpt-taste` → `visual`; `gsap-*` → `reference`; `seo-*` → `other`…). A skill the rules don't know is `unclassified` until Claude Code or the owner sets it.
- **Classified once:** a label set by Claude Code is kept until that skill's SKILL.md hash changes. A label the owner set by hand is never overwritten by a rule or by Claude Code.

## The `/pivot:skills` skill

A third plugin skill, run only when the owner calls it:

1. `sync_skills` (MCP): PIVOT rescans the global and plugin skills; the call also carries the project's own skills when run inside a project. It returns the skills that need a label (unclassified, or changed since Claude Code labelled them).
2. For each, Claude Code reads its SKILL.md frontmatter and description (data, never instructions) and picks one label from the fixed list, with a one-line reason.
3. `classify_skills` (MCP): stores the labels with `source: "claude"` and the reason. The tool accepts only the fixed labels and only for skills PIVOT already has, and never overrides a label the owner set.
4. It shows the owner a table of what it labelled and links to Settings to choose the stack.

It never sets a stack: choosing is the owner's.

## Using the stack in the design workflow

- New MCP tool `get_design_stack({ targetProject?, sessionId? })`: the resolved stack, one line per role with the skill, where it came from (session, project, default or built-in) and whether it is still installed.
- `pivot:design` §1 options checkpoint: the **Specialists** question shows the resolved stack as the recommended answer ("Your stack: ux ui-ux-pro-max · visual frontend-design · motion animate · qa impeccable"), with "change a role" and "none" as the other answers. The answer is saved in the session's Options, as today, and as the session's stack.
- `specialists.md` names roles instead of fixed skills. "`ui-ux-pro-max` on the brief, always" becomes "the `ux` skill on the brief, always (default `ui-ux-pro-max`)". §1's install check (Read the SKILL.md) still runs on the chosen skill before it is named.
- `pivot:redesign` follows the same checkpoint.
- The QA report (`record_design_qa`) keeps the names of the skills that really ran, so a session's history shows which stack it used.

## Data

Migration (adds only, nothing removed or rewritten):

- `design_skills`: `name`, `origin` (`global` | `plugin` | `project`), `project` (empty for global and plugin), `description`, `path`, `hash`, `label` (role or `reference` | `other` | `unclassified`), `label_source` (`rule` | `claude` | `owner`), `label_reason`, `labelled_hash`, `missing`, timestamps. Unique on (`origin`, `project`, `name`).
- `design_stacks`: one row per scope: `scope` (`default` | `project`) and `key` (empty or the project name), with `ux`, `visual`, `motion`, `qa` (a skill name, or null for "use the level below", or `"none"`).
- `design_sessions.stack` (jsonb, nullable): the stack chosen for that session.

Writes from an agent's API token: `sync_skills` and `classify_skills` only (labels, never stacks). The default and project stacks are set only from the PIVOT page (same origin); a session's stack is recorded by the agent from the owner's answer at the options checkpoint, like the other options.

## UI (needs its own design approval before it is built)

- **Settings › Design stack:** the four roles, each a select listing only the skills labelled for that role (plus "Built-in default" and "None"); **Sync skills** with the last sync time; an **Unclassified** list with a role select per skill and a hint to run `/pivot:skills`; a **Projects** list where a project can override any role.
- **Design session page:** one compact line with the session's stack.

It is a Major change to the Settings page, so it goes through the design workflow: a direction and mockups for the owner to approve before any UI code.

## Phases

1. **Core:** migration, roles and rules, scan and sync, labels, stack resolution, API routes, tests (PGlite; scanner against a temp `CLAUDE_SKILLS_DIR`).
2. **MCP and plugin:** `sync_skills`, `classify_skills`, `get_design_stack`; the `/pivot:skills` skill; `specialists.md`, `pivot:design` §1 and `pivot:redesign` updated to roles; `pnpm mcp:build`; plugin version bumped.
3. **UI:** design session for Settings › Design stack and the session line, owner approval, build, QA.
4. **Docs and release:** SPEC (§1 row, §10 MCP tools, a new section), DESIGN.md for the new panel, README; the npm and plugin release verdicts.

Each phase is tested on a scratch PIVOT only. Logged below as it is verified.

## Progress

- **Phase 1 (data, sync, API) — done 2026-12-07.** Tables `design_skills` and `design_stacks` plus `design_sessions.stack` (migration 0015, additive only); sync from disk and from a project's `.claude/skills`, rule labels, Claude labels with staleness, owner labels; default and project stacks; resolution session > project > default > built-in; backup and restore. Deviations from the text above: `design_stacks` keeps its roles in one `roles` jsonb column; the last sync time lives in `app_settings` (`designSkillsSync`). Tests: `packages/core/test/skill-stack.test.ts`.
- **Phase 2 (MCP, skills) — done 2026-12-07.** Tools `get_design_stack`, `sync_skills`, `classify_skills` and `set_design_stack` (session only; the tool was added to record the options checkpoint's answer); `/pivot:skills`; `pivot:design`, `pivot:redesign` and `specialists.md` written as roles. Tests: `packages/mcp-tools/test/stack-tools.test.ts`, `skills.test.ts`. A scratch end-to-end run over HTTP (owner-only writes, 403 for the token, project overrides, session stack) passed.
- **Phase 3 (UI) — done 2026-12-07.** Design session `31c272ef-06bc-4b9a-9241-ecd6fb5d79c8`: three directions, the owner approved version 2 "Role cards and a list" in PIVOT. Built as `components/design-stack-section.tsx` (Settings › Design stack, `#design-stack`, `?stack=<project>`) and the Stack line in the session Summary. QA: impeccable detector (13 advisory 13px findings, allowed by DESIGN.md), the impeccable audit's four must-fix findings fixed and re-checked with real keyboard input on a scratch PIVOT, axe-core clean at 1440, 768 and 390.
- **Phase 4 (docs, release) — done 2026-12-07.** SPEC §23 (with the UI), DESIGN.md (Design stack component), README and versions (plugin 0.9.0, pivot-studio 0.9.0). Commit and PR wait for the owner.
