# Design sessions by project and repo

Proposed and approved on 2026-12-11 (the owner: "ok, làm Phase 1 và 2 đi"). Phases 1 and 2 built on 2026-12-11; Phase 3 waits for a design the owner approves.

## Why

Each design session has one free-text `targetProject`, which the agent types in. Across the owner's 50 sessions (read on 2026-12-11), the same place carries different names:

- `viliha/website` and `website`;
- `viliha/console` and `console`;
- `stan-bag`, `stan-bag (PIVOT, apps/web)` and `pivot`;
- `rainbow (apps/web/penguin)` and `rainbow/apps/web/penguin`.

The owner wants sessions grouped the way their work is laid out. A Claude Code session opened in `~/Projects/viliha` designs for several repos in that folder (`website`, `console`). Its sessions belong to one project, which the owner names (for example "ODIN"), split by repo.

Checked on 2026-12-11: Claude Code starts the PIVOT MCP server in the session's folder. Every running server's working directory was the folder its session was opened in (`~/projects/viliha`, `~/projects/pulse/rainbow`, this checkout). So the MCP server knows the project without the agent typing it.

## Decisions (the owner's answers, 2026-12-11)

| Question                       | Answer                                                                                                                                                                                             |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What identifies a project      | The folder the Claude Code session was opened in. Its display name starts as the folder's name, and the owner can rename it in PIVOT (`viliha` → "ODIN"). Later sessions from that folder join it. |
| What identifies a repo         | The repo's git remote (`viliha/website` → "website"). Two clones of one repo (`console`, `console-401`) are one repo. A repo without a remote falls back to its folder name.                       |
| A session that touches 2 repos | It lists every repo it touches and appears under each, marked "also in console".                                                                                                                   |
| The 50 existing sessions       | PIVOT sorts them by their old text. The ones it can't place go to **Unsorted**, and the owner moves any session in PIVOT. `targetProject` stays as it is.                                          |

## Phase 1: data, core and API

**Schema** (migration 0016, additive only):

- New table `design_projects`: `id`, `name` (display, editable), `paths` (`text[]`, the canonical folder paths that belong to it, unique across projects), `created_at`, `updated_at`.
- On `design_sessions`, two new columns:
  - `project_id`: nullable, references `design_projects`, `on delete set null`. Null means Unsorted.
  - `repos`: `jsonb`, default `[]`. Each entry is `{ key, name, remote?, path? }`, where `key` is the normalised remote (`github.com/viliha/website`), or `local:<folder name>` without one.
- `target_project` stays, and is still written: the skill stack's project scope reads it (`skill-stack.ts`).

**Core** (`packages/core/src/design-projects.ts`):

- `resolveProject(path)`:
  - canonicalises the path (`realpath`, so `~/Projects` and `~/projects` are one);
  - returns the project that has it, else a project with no paths whose name matches the folder's name (it gets the path), else a new project named after the folder.
- `saveDesignBrief` takes optional `workspace` and `repos`. They are only used when a session opens; with a `sessionId`, new repos are added to the session's list.
- `listDesignSessions` takes `projectId`, or `unsorted`, and returns each session's project and repos.
- `renameProject`, `moveSession(sessionId, projectId | null, repos)`. A merge (one project into another) moves the sessions and the paths.
- `suggestPlacement(targetProject)` sorts the old text:
  - the part before the first `/` or ` (` is the project;
  - the rest names the repo;
  - `stan-bag` is read as `pivot`;
  - anything else goes to Unsorted.

  It only suggests. Old sessions are placed when the owner confirms (Phase 3).

**API:**

- `GET /api/design/projects`;
- `PATCH /api/design/projects/[id]` (name, or `mergeInto`);
- `PATCH /api/design/sessions/[id]` gains `projectId` and `repos`;
- `GET /api/design/sessions` gains `projectId` and `unsorted`;
- `GET /api/design/projects/suggestions` lists the placements for sessions with no project.

The same origin or the API token is needed, as for every write.

**Tests:** resolving paths (case, symlink, a pathless project with the folder's name), repos added to an open session, moving, merging, the suggestions on the 50 names above, and the migration on PGlite.

## Phase 2: MCP and skills

- The MCP server sends `workspace: process.cwd()` with every `save_design_brief` that opens a session. The agent never types it.
- `save_design_brief` gains an optional `repoPaths` (paths relative to the session's folder, or absolute).
  - The MCP server reads each one's `origin` remote with `git -C <path> remote get-url origin`, locally. Only the normalised remote and the folder name are sent.
  - Left out, it uses the repo that holds the session's folder, if there is one.
  - With a `sessionId`, it adds repos the build reaches later.
- `get_design_session` without a `sessionId` lists **this folder's project** by default, grouped by repo, with Unsorted last. `allProjects: true` lists every project. `repo` filters by repo name.
- `pivot:design` and `pivot:redesign` SKILL.md: pass `repoPaths` for the repo or repos the design is for, and add one when the build reaches another. Resume from the listing of this project.
- The plugin's version is raised (minor). `pnpm mcp:build` refreshes `plugin/server/server.js`.

## Phase 3: PIVOT's UI (design approval first)

This changes the structure of the Design sessions page, so it goes through `pivot:redesign` as a **Major** change. There are mockups in PIVOT, and nothing is built before the owner approves one. What it has to hold:

- **`/design`:** sessions grouped by project, then by repo, newest first in each. A session in two repos shows in both with "also in …". **Unsorted** is last.
- **Projects:**
  - rename a project in place;
  - merge one into another;
  - show which folders belong to a project.
- **Each session:**
  - a project › repo line at the top of its page;
  - a **Move to…** action (project, and its repos).
- **Old sessions:** a one-time **Sort old sessions** review. It shows PIVOT's suggestions, and the owner confirms or changes each before anything is placed.

## Release

- npm: a minor raise of `pivot-studio`, since the package and its migration change.
- Plugin: a minor raise.
- Migration 0016 only adds a table and two columns. It runs on Neon when the owner's PIVOT starts after the release PR. That PR needs the owner's explicit yes, as every release does.
- SPEC: a new §1 row, the design session section (§17), the MCP tool list, and the API list. DESIGN.md: the grouped list.

## Out of scope

- The skill stack's project scope keeps using `targetProject`. Moving it to projects is a later change.
- Syncing projects between machines: PIVOT is local to one owner.

## Progress

| Phase                  | State            |
| ---------------------- | ---------------- |
| 1. Data, core and API  | built 2026-12-11 |
| 2. MCP and skills      | built 2026-12-11 |
| 3. UI (after approval) | built 2026-12-11 |

### Phases 1 and 2 report (2026-12-11)

- **Built:**
  - Migration 0016 (additive): `design_projects`, `design_project_paths`, and `design_sessions.project_id` and `repos`.
  - Core: `design-repos.ts` (pure: remotes, repos, guesses for old text) and `design-projects.ts` (resolve, find, list, create, rename, merge, file, suggestions).
  - `saveDesignBrief` takes `workspace` and `repos`. `listDesignSessions` takes `projectId`, `unsorted` and `repo`.
  - The API routes above, and the `design.projects` capability.
  - Backups carry projects and their folders.
  - MCP: `local-repos.ts` (the session's folder, repos by `git remote get-url origin`), `save_design_brief` with `repoPaths`, and `get_design_session` listing this folder's project by repo.
  - The skills pass `repoPaths`. Plugin 0.10.0, `pivot-studio` 0.10.0.
- **Beyond the plan:**
  - A session with no project that is continued from a folder joins that folder's project. A filed one never moves.
  - A folder inside a project's folder belongs to that project. Without this, a session opened in `viliha/website` would have made a project named "website". It was found by the end-to-end run below.
  - Backups and restores carry projects, which the plan didn't list.
  - The `design.projects` capability lets the MCP server list sessions as before with an older app.
- **Tests:**
  - core `design-projects.test.ts`: 11 tests;
  - a backup test with projects;
  - mcp-tools `design-projects-tools.test.ts`: 9 tests, with real git repos in a temp folder;
  - the existing design and write-tool tests still pass.
- **End-to-end run on the scratch PIVOT:**
  - The built `plugin/server/server.js` ran over stdio from a temp `viliha` folder holding two git repos. One remote carried a fake token.
  - Results:
    - sessions filed under viliha › website and viliha › console, the shared one under both;
    - a missing repo path was reported;
    - the rename to "ODIN" through the API held, and a later session joined ODIN;
    - `repo` and `allProjects` listed as expected;
    - the stored data has no trace of the token;
    - a write without the token was refused (403).
  - The run found two gaps, both fixed: an inner folder made its own project, and a `repo` filter still listed the session's other repo.
- **Not done here:**
  - Phase 3, the UI (done below).
  - Filing the owner's 51 existing sessions waits for that UI's **Sort old sessions** review.

### Phase 3 report (2026-12-11)

- **Design:** `pivot:redesign`, Major, path B (direct).
  - Two directions as mockups in PIVOT (design session `e927153c`): "Sections" and "Project rail".
  - The owner approved version 2, **Project rail**, in PIVOT.
  - Motion: standard, CSS only. M2 lights the landed row, M3 folds a placed group, M4 is the hover; there is no press scale.
  - Specialists:
    - `ui-ux-pro-max` ran on the brief and was partly adopted (it caught wrong counts in the brief);
    - `animate` ran on the motion and was adopted, except the press scale;
    - QA: the slop check, then the `impeccable` audit through `pivot:specialist`.
- **Built:**
  - `components/design-projects.tsx`:
    - the rail, and a picker below 1024px;
    - All sessions;
    - the project pane: rename in place, Merge into…, Folders, repo pills and repo groups with "also in".
  - `components/design-sort.tsx`: the Sort old sessions review.
  - `components/design-move.tsx`: the session's place line, and Move to… with Undo.
  - `components/design-project-bits.tsx`: the shared row.
  - The session page shows its place, has Move to… in More actions, and its details read "Project" and "Saved as".
  - Core: `fromRepoName` on suggestions (a guess from a lone repo name starts unchecked), and `deleteEmptyDesignProject` behind `DELETE /api/design/projects/[id]`, the Undo of a Place or Move that made a project.
- **Beyond the plan:**
  - The DELETE route, which Undo needs.
  - M2 marks the row with `data-landed` instead of `:target`. The rows are drawn after the URL changes, so the browser never matches `:target`; this was found in testing.
- **Tests:**
  - Core: 11 design-project tests, now covering `fromRepoName` and the empty-project delete.
  - `pnpm check` passes.
- **Checked on the scratch PIVOT,** with 51 old sessions seeded from the real titles. Real input, state read back (`scratchpad/p3/qa.mjs`, 31 checks):
  - Place and Undo, with the live count, focus moving to the next group, and the new project removed.
  - Rename: Esc cancels, Enter saves, focus returns.
  - Merge: Cancel has focus, and Merge is disabled with one project.
  - Folders.
  - Move to a new project and Undo, which restores the project and repos and removes the made project.
  - M2 lights the landed row, then turns off.
  - M3 folds the group (399 → 1px), and under reduced motion the group is replaced at once.
  - The picker below `lg`.
  - No horizontal scroll at 320, 390, 768 or 1440.
- **Found and fixed while testing:**
  - The rename field kept the old name when opened.
  - The Merge button showed ember.
  - The folder path widened the Move dialog.
  - The name field after "New project…" lost the first keystrokes. It now takes focus at once. A key sent 0ms after the click can still go to the Select while it closes; a person's 150ms pause is fine.
  - The new-project field was invisible on its card.
  - On phones, the Sort rows put the repo select before the old name.
  - Intro lines ran to about 100 characters.
- **QA:**
  - The slop check (`impeccable detect`) found no blocking issue. Its advisories:
    - lines too long, fixed;
    - 13px, which is PIVOT's documented meta size;
    - Geist, which is PIVOT's own font.
  - The `impeccable` audit through `pivot:specialist` scored 18/20. Fixed after it:
    - one `main` landmark instead of two;
    - Undo of a Place reads each session's repos when it is placed;
    - a Place retried after a failure reuses the project it made;
    - focus lands on the merged-into project's title, and on the progress line after the last group;
    - repo pills use `aria-current="true"` and the picker marks its entry;
    - 44px controls on touch screens;
    - the row hover eases over 150ms;
    - a failed Move removes the project it made.
  - Left as follow-ups:
    - lists stop at 200 sessions;
    - the status chip blends into a hovered row.
