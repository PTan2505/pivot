# PIVOT MCP server

Lets Claude Code search and look at your PIVOT library while you design and build. It runs over **stdio**: Claude Code starts it, and it reads from the PIVOT app running on your machine through the app's HTTP API. The tools themselves live in [`packages/mcp-tools`](../../packages/mcp-tools) and don't depend on how they're served.

## Read tools

| Tool                   | What it does                                                                                                                                                                                                                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `search_references`    | Search references (or sources, skills…) by words and facets, inside a collection (by name or id) or from a source (by host or id). Up to 25 results per page, with a cursor for the next page.                                                                                     |
| `get_reference`        | One item's link, description, your notes, facets, collections, which screenshots exist, and its `motionEvidence`: `observed` only when PIVOT recorded the page scrolling (with source, keyframes and limits), otherwise `unknown`.                                                 |
| `list_facets`          | What the library can be filtered by: types with counts, facet values in use, source categories, collections.                                                                                                                                                                       |
| `get_reference_images` | The screenshots as images: the cover (first screen), the full page in 960px-wide slices (about 2,000 tokens each), the motion keyframes in scroll order (`which: "keyframes"`) or interaction-state stills (`which: "states"`), paged with `fromSlice`, at most 4 images per call. |

## Outside the library

| Tool              | What it does                                                                                                                                                                                                                                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `search_external` | Searches the free public component catalogs PIVOT indexes on this computer (Magic UI, React Bits, shadcn/ui, Canvas UI) and lists search links for other sites, optionally of one `category` (`motion` gives motion sites to browse). Read-only. Nothing is saved; the links are places to browse, not references. |

## Write tools (need the API token)

| Tool                     | What it does                                                                                                                                                                                                                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `save_design_brief`      | Saves a design brief in PIVOT at a milestone: `initial` (opens a design session, filed under this folder's project and the repos in `repoPaths`), `approved`, `major_change`. The same brief twice is one snapshot.                                                                                          |
| `record_design_decision` | Records a `change` after approval or a `deviation` found in QA. Never an approval: only you approve, in PIVOT.                                                                                                                                                                                               |
| `save_design_mockups`    | Saves a round of 1–9 static mockups (files are inlined), each of which must have passed `mockup-check.mjs` when the plugin's scripts are there, on the session's page, where the user can approve one with a note; it may name the feedback it answers and propose a DESIGN.md change. Only while exploring. |
| `record_design_qa`       | Records the QA report while building: the slop check, the specialist ledger with run labels, what stayed unverified. Refuses a report missing a part.                                                                                                                                                        |
| `record_chat_approval`   | Records the user's approval given in the chat (source `chat`): their words quoted exactly, the version's id and digest. Counts like an approval in PIVOT; PIVOT can't check the words are the user's.                                                                                                        |
| `set_design_status`      | Moves a session to `building` (only from approved) or `done` (only from building, after a QA report). The same status twice changes nothing. Never sets the others.                                                                                                                                          |
| `get_design_session`     | Reads a session's briefs, decisions (approvals are always yours, made in PIVOT), mockup rounds and your feedback on them, or lists this folder's project's sessions by repo (`allProjects` for every project) (read-only).                                                                                   |
| `get_feedback_images`    | Shows the pins you placed on a mockup in PIVOT: the area around each pin on the version's render, with its number and your note (read-only).                                                                                                                                                                 |
| `set_design_stack`       | Records the skills the user chose for one design session at the options checkpoint (one per role, extras with their job, the reason), with their words. `get_design_session` shows them on a resume.                                                                                                         |
| `suggest_metadata`       | Suggests facets, a collection, a title or a visual description for a reference. They wait in the Inbox until you accept them.                                                                                                                                                                                |
| `annotate_reference`     | Appends a dated "agent" line to a reference's notes; your own text isn't changed.                                                                                                                                                                                                                            |
| `save_reference`         | Saves a page to the library (only when you ask): duplicates skipped, screenshots taken in the background, lands in the Inbox.                                                                                                                                                                                |

Briefs and decisions are kept in PIVOT, never written into the project you are working on. Nothing an agent writes overwrites what you confirmed.

Errors come back as tool results with a code the agent can act on: `not_found`, `invalid_input`, `invalid_cursor`, `no_images`, `app_unreachable` (PIVOT isn't running), `app_timeout` (PIVOT is running but slow; a write may still be saved), `app_outdated` (PIVOT is older than this server), `read_only`, `unauthorized` (the token is missing or wrong), `conflict` (the item's current state doesn't allow it, e.g. a status out of order).

## Set up

The usual way is the Claude Code plugin, which registers this server for you: see the root [README](../../README.md#design-with-claude-code). It ships the server as `plugin/server/server.js`, one file bundled from this folder.

To register it by hand instead (without the plugin):

1. Start PIVOT (`npx pivot-studio`, or `npm start` at the root of a checkout; both serve `http://127.0.0.1:4321`). The MCP server only reads through it.
2. Build the server:
   ```bash
   pnpm mcp:build
   ```
   This writes one self-contained file to `apps/mcp/dist/server.js` and the same file to `plugin/server/server.js`. Commit the second one when it changes: the plugin uses it as committed, and a test fails when it is stale.
3. Register it with Claude Code. For every project on this machine:
   ```bash
   claude mcp add pivot --scope user -- node /absolute/path/to/pivot/apps/mcp/dist/server.js
   ```
   Or only inside this repo, from its root:
   ```bash
   claude mcp add pivot --scope project -- node apps/mcp/dist/server.js
   ```
4. In Claude Code, `/mcp` should list `pivot` with its tools. Ask something like "find dark pricing pages in PIVOT". Don't keep this and the plugin at the same time: you would get every tool twice.

### Configuration

| Variable      | Default                                              | Meaning                                                                          |
| ------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------- |
| `PIVOT_URL`   | `http://127.0.0.1:4321`                              | Where the PIVOT app is running.                                                  |
| `PIVOT_TOKEN` | contents of `<PIVOT_DATA_DIR or ~/.pivot>/api-token` | The API token (Settings in the app). Reads don't need it; every write tool does. |

With the plugin, set `PIVOT_URL` through its **PIVOT address** option. By hand, pass them with `claude mcp add … -e PIVOT_URL=http://127.0.0.1:4400 -- node …`. Nothing secret is stored in the repo.

## Troubleshooting

- **`app_unreachable`:** PIVOT isn't running at `PIVOT_URL`. Start it, then retry; the server doesn't need restarting.
- **`app_timeout`:** PIVOT is running but didn't answer in time, usually because its database or storage is slow. Don't start it again. A write goes on in PIVOT after the timeout and may already be saved: look at the item (for mockups, `get_design_session` or the session's page) before sending it again. Saving the same set of mockups again is safe: it returns the round PIVOT already has. Calls have 20 seconds; uploads (`save_design_mockups`, a My design's files) have 60 seconds plus 10 per MB, up to 4 minutes.
- **Tools missing in `/mcp`:** rebuild (`pnpm mcp:build`) and restart Claude Code. The server logs to stderr: run `node apps/mcp/dist/server.js` by hand and it prints `PIVOT MCP ready (23 tools), reading <PIVOT_URL>`.
- **Search results differ from the app:** both use `searchResources` / `listResources` in `packages/core`. Check you're pointing at the same app (`PIVOT_URL`) and that it was rebuilt after the last pull.

## Remove

```bash
claude mcp remove pivot --scope user
```

## Design skills

The plugin's two skills tell Claude how to use these tools:

- **`/pivot:design`** for new screens. The flow is:
  1. understand;
  2. `list_facets`, search and look;
  3. a brief with attributed references, saved as `initial`;
  4. 2–3 mockups by default, saved to the session in PIVOT;
  5. your explicit approval: **Approve version n** in PIVOT with your owner passphrase (set it once in your own terminal with `pnpm owner:passphrase`), or approve the named version in the chat, which Claude records with your words (Claude waits on it in the background and builds right away);
  6. build;
  7. QA.
- **`/pivot:redesign`** for existing UI. It sets a path and a risk level (small fix / Minor / Major) that decides the approval step. It also checks the impact on shared code, and compares the result with "before" screenshots.

- **`/pivot:console`** adds what consoles need to those two, and **`/pivot:review`**, **`/pivot:polish`**, **`/pivot:flow`**, **`/pivot:animate`** and **`/pivot:audit`** improve a screen that exists, without a design session.

The two workflow skills share an optional-specialist policy (`plugin/skills/design/specialists.md`). They live in [`plugin/skills`](../../plugin/skills); the full walkthrough is in the root [README](../../README.md#design-with-claude-code).
