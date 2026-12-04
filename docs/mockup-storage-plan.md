# Mockup storage: move mockup HTML out of the database

Approved by the owner on 2026-12-03. Phase 1 (code and tests) is built on `feat/mockup-blob-storage`; phase 2 (the rollout on the real PIVOT) waits for the owner's go-ahead, step by step.

## Why

Design session mockups are the largest thing in the database. Measured on the real PIVOT on 2026-12-03 (read-only queries, figures computed in Python):

- Neon holds 106.1 MB. The `design_mockups` table is 89.8 MB of it (85%): 216 versions in 40 sessions, 112.6 MB of HTML before Postgres compresses it. The median version is 474 KB; the largest is 1.65 MB.
- 54% of that HTML (61.2 MB) is fonts and images embedded as base64 `data:` URIs: fonts 24.5 MB, WebP 16.4 MB, JPEG 10.1 MB, PNG 9.0 MB, SVG 1.1 MB.
- Those embeds repeat. 1,699 embeds of 1 KB or more are only **143 different files, 5.3 MB in all**: every version carries its own copy of the same fonts and images.
- R2 holds 74.8 MB. It costs far less per GB than Neon storage.

Nothing is urgent (Neon is at about 21% of the Free plan's 0.5 GB), but mockups grow with every session and are never deleted.

## The owner's decision (2026-12-03)

The owner chose option 1, with the HTML moved to R2 compressed. Screenshots in place of HTML were considered and rejected: about 135 MB in R2 for two widths, and they would lose interaction (112 of 216 versions are interactive), responsive behaviour, the approval digest check, element feedback and the ability to continue from an old round.

## Design: a storage change only

What the app, the MCP tools and the owner see does not change. **Every reader still gets the exact bytes that were saved**, and the approval digest still checks them.

### On save

`saveDesignMockups` splits each version's HTML in two before storing it:

1. **Blobs.** Every base64 payload of a `data:` URI that is at least 1 KB and canonical (decoding and re-encoding it gives the same text) is decoded and stored once in the blob store at `mockup-blobs/<sha256>`, with its MIME type. A payload already there is not written again.
2. **Skeleton.** The HTML with those payloads cut out is gzipped and stored at `mockup-html/<sha256 of the skeleton>.html.gz`.
3. **The row** keeps the metadata it has today (title, round, `interactive`, `digest`, `roundDigest`) plus:
   - `html_key`: the skeleton's key;
   - `html_storage`: `r2` or `local`, like an asset's `storage`, so a file stays readable if the storage mode changes;
   - `html_parts` (jsonb): where each payload goes back, as `[{ at, sha256 }]` offsets into the skeleton, in order;
   - `html_bytes`: the original size.

   `html` is null for a stored version.

Offsets are used rather than placeholder text, so nothing in a mockup can collide with a marker. A payload under 1 KB, or one that isn't canonical base64, stays inline in the skeleton untouched. Today there are 145 small ones and no non-canonical ones.

The files are written before the row is inserted. If the insert fails, the files are left without a row; they are content-addressed and reused by the next save, the same as assets today.

### On read

A single helper, `mockupHtml(row)`, replaces every direct read of `designMockups.html`:

- If `html` is set (a version not moved yet), it returns it.
- Otherwise it reads the skeleton, gunzips it, puts the payloads back at their offsets (re-encoded from the blobs), and checks `mockupDigest(result, interactive) === digest`. **On a mismatch or a missing file it throws; it never serves different bytes.**
- Rebuilt HTML is cached on disk in the data folder's cache, keyed by digest. `pruneAssetCache` removes cache files after 7 days. Blobs are also kept in a small in-memory cache, because one session's versions share them.

The readers it covers, all found by searching the code:

| Where                                                                       | What it does with the HTML                                                                  |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `getDesignMockupHtml` (`design.ts`), used by `GET /api/design/mockups/[id]` | serves a version to the session page; the CSP and `immutable` cache header stay as they are |
| `verifiedDigest` (`design.ts`)                                              | the approval check                                                                          |
| `getDesignSession` (`design.ts`)                                            | recomputes the digest of versions an approval is bound to                                   |
| `versionRow` / `versionHtml` (`design-feedback.ts`)                         | renders a version for feedback                                                              |
| `saveDesignMockups` (`design.ts`)                                           | computes `roundDigest` from the incoming HTML (unchanged)                                   |
| Backup export (`backup.ts`)                                                 | writes each version's HTML inline, so the backup format doesn't change                      |
| Backup restore (`backup.ts`)                                                | stores restored versions through the new save path                                          |

### Schema (migration 0014, adds only)

- New nullable columns: `html_key`, `html_storage`, `html_parts`, `html_bytes`.
- `html` loses `NOT NULL`.
- A check constraint: `html IS NOT NULL OR html_key IS NOT NULL`.

Nothing is dropped. Migrations run when PIVOT starts (`db/client.ts`), so **the first start of the real PIVOT on this code applies 0014 to Neon. That start needs the owner's explicit go-ahead.**

## Moving the existing 216 versions

A script, `scripts/mockups-to-blob-store.ts`, works in steps. It is resumable and idempotent, and it never deletes a file.

| Step       | What it does                                                                                                                                                                                                                                                           | Writes                  |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| A. Dry run | Counts versions, bytes, unique blobs and the expected sizes                                                                                                                                                                                                            | nothing                 |
| B. Copy    | For each inline version: store the blobs and skeleton, read them back, rebuild, and check the rebuilt HTML is byte-identical to the column (sha256) and matches `digest`. Then it fills `html_key`, `html_storage`, `html_parts` and `html_bytes`. **`html` is kept.** | R2, and the new columns |
| C. Verify  | Rebuilds every version from storage and compares it with `html`                                                                                                                                                                                                        | nothing                 |
| D. Clear   | Sets `html = NULL` on versions that passed step C, in batches, then runs `VACUUM FULL design_mockups` to give the space back                                                                                                                                           | Neon                    |
| Reverse    | `--inline` writes the HTML back into `html` from storage                                                                                                                                                                                                               | Neon                    |

- **Steps B and D each need the owner's go-ahead, separately.** Before step B, the owner downloads a PIVOT backup (Settings › Backup) and, if they want a second copy, creates a Neon branch in the Neon console.
- Until step D the change can be undone by ignoring the new columns, because the reader uses `html` first. After step D, `--inline` restores it.
- Neon keeps history for its restore window, so the smaller size shows up on the Neon dashboard only after that window has passed.

## Expected result

Measured with the same rules on the real data (read-only, 2026-12-03):

|                             | Today       | After                                     |
| --------------------------- | ----------- | ----------------------------------------- |
| Neon, `design_mockups`      | 89.8 MB     | the metadata and offsets: under 1 MB      |
| R2, mockup skeletons (gzip) | 0           | 12.1 MB (51.5 MB before gzip, ratio 0.24) |
| R2, mockup blobs            | 0           | 5.3 MB (143 files)                        |
| **Mockups in all**          | **89.8 MB** | **about 17.4 MB**, 81% less               |

For comparison, gzipping each whole version without splitting out the blobs would give 56.9 MB.

## Out of scope

- Deleting sessions or versions. Mockups stay history, as SPEC §15 says.
- Garbage-collecting blobs. Nothing deletes a version today, so every blob stays in use. If deletion is ever added, it needs reference counting over `html_parts`.
- Serving blobs by URL instead of inlining them. The mockup CSP allows no other source, and inlining keeps the bytes exactly as approved.

## Tests

- **Core (PGlite, and R2 against s3rver):**
  - round trips that come back byte-exact: fonts, several images, one blob used twice, payloads under 1 KB, non-canonical base64, URL-encoded `data:` URIs left alone, a 2 MB version, HTML with no embeds;
  - `digest` still verifies;
  - a changed or missing blob or skeleton throws;
  - versions still inline keep working;
  - backup then restore gives identical HTML;
  - `getDesignSession`, approve and feedback rendering work on stored versions.
- **Migration script on a scratch PIVOT:** restore a backup of the real PIVOT into a scratch PIVOT (local storage, never `.env`), then run steps A to D and the reverse. Check every version's sha256 before and after, and that the session pages show the same versions.
- `pnpm check`.

## SPEC and docs

- SPEC §15: rewrite the `design_mockups` line ("The HTML is stored directly in the database…") to describe where it is stored now, and how it is checked when read.
- SPEC §1: a decision row for mockup storage.
- No DESIGN.md change: nothing visible changes.
- npm: a minor release, because the stored format and the migration change.

## Phases

1. **Code and tests:** the save and read helpers, migration 0014, the readers, backup, and the script. One PR into `dev`. Verified on a scratch PIVOT only.
2. **Rollout on the real PIVOT,** one go-ahead per step:
   1. restart on the new code, which applies 0014;
   2. backup;
   3. step B;
   4. step C;
   5. step D.

   Each step's result is reported before the next one.

## Progress

### Phase 1: code and tests (2026-12-03)

Built on `feat/mockup-blob-storage`: `packages/core/src/mockup-store.ts` (split, store, rebuild, check), `mockup-move.ts` and `scripts/mockups-to-blob-store.ts` (run with `npx tsx`), migration 0014, the readers in `design.ts` and `design-feedback.ts`, the mockup route (409 for a version whose files changed or are gone), and backup. Tests: `test/mockup-store.test.ts` and a mockups case in `test/r2.test.ts` (s3rver); `pnpm check` passes.

Tried on a scratch PIVOT restored from a backup of the real one (taken through the running app, read-only), with every mockup put back inline as it is in Neon today:

| Step                       | Result                                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Dry run                    | 216 versions, 118.0 MB of HTML; 143 blobs (5.5 MB), skeletons 54.0 MB, 12.7 MB gzipped (decimal MB)        |
| Copy, then copy again      | 216 copied, none failed; the second run changed nothing                                                    |
| Verify                     | 216 checked, none failed                                                                                   |
| Clear                      | 216 cleared and vacuumed: the table went from 94.3 MB to 0.29 MB (PGlite)                                  |
| Served after clear         | all 216 byte-identical to the backup, through the core and over HTTP (same CSP), cold and warm cache       |
| Sessions                   | 44 read, no version reported missing; an approved version still shows Approved                             |
| A changed skeleton         | the route answers 409 and serves nothing; putting the file back serves the exact bytes again               |
| Inline, verify, clear      | 216 written back, then checked and cleared again, byte-identical each time                                 |
| Backup of the stored state | same HTML as the original backup for all 216, and no storage columns in it                                 |
| Script guards              | refuses with no `PIVOT_DATA_DIR`, with `~/.pivot`, with `DATABASE_URL` or R2 keys set, and an unknown step |

Phase 2 has not started: nothing touched Neon or R2.

### Phase 2: rollout on the real PIVOT (2026-12-03 to 2026-12-04)

Each step was run with the owner's go-ahead, and its result was reported before the next one.

| Step       | Result                                                                                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Restart | 0014 applied to Neon on `dev` (6599b17); 216 versions still inline, all served byte-identical                                                  |
| 2. Backup  | a full backup through the app; 216 versions match their digests, 258 asset files match their sha256                                            |
| 3. Copy    | 216 copied to R2 and read back byte for byte, none failed (about 12 minutes)                                                                   |
| 4. Verify  | 216 rebuilt from R2 without the cache, all identical to the database and their digests                                                         |
| 5. Clear   | 216 cleared and vacuumed: `design_mockups` went from 90 MB to 288 kB, the database from 106 MB to 17 MB                                        |
| After      | the real PIVOT serves all 216 byte-identical to the backup; 44 sessions read with no version missing; an approved version still shows Approved |

The first `--real` run stopped before writing anything: `postgres` doesn't resolve from the repo root. The script now loads it from `packages/core`.
