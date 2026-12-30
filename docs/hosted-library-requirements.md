# The public sample library: requirements

Written on 2026-12-30 for the owner's approval. **Nothing here is built yet.** Why there is a public library and what was decided is in [hosted-library-plan.md](hosted-library-plan.md); this says exactly what it must do: who may do what, where a sample lives, how it is built, published, read and taken away.

**In scope:** the owner's own designs and kits, from their PIVOT to everyone. **Not in scope:** the skills, which the owner improves separately (they only get a contract to read by, §7), accounts, other people's uploads, payments, references and third-party components.

**Must** is needed before anything is public. **Should** can follow, and says so when it does.

## 1. In one picture

```mermaid
flowchart LR
  subgraph Mac["The owner's computer"]
    D["Saved design<br/>(private)"] --> C["Candidate<br/>built and checked"]
    C --> R{"Owner looks,<br/>types the passphrase"}
  end
  R -->|copy| P[("Public store<br/>files only")]
  P --> S["Site"]
  P --> A["Claude Code"]
  P --> Z["Zip download"]
```

Files move one way, from left to right. The public side has no link back: it doesn't know the owner's PIVOT exists.

## 2. Who may do what

| Who                                                           | May                                                           | May not                                                                      |
| ------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| **Visitor**, or an agent on their machine                     | read everything in the public store, with no login            | write anything, list the bucket, see that a private or withdrawn item exists |
| **Owner**, at their PIVOT, with the passphrase                | publish, publish a new version, withdraw                      | publish something the gate (§5) refuses                                      |
| **The owner's agent**, or anything with PIVOT's API token     | prepare a candidate, read the gate's report, fix what it says | publish or withdraw                                                          |
| **The builder** (this machine, or the private GitHub builder) | read one job and hand back its result                         | hold any key of the public store, or reach the network while building        |
| **The site**                                                  | read the public store, like any visitor                       | hold a key, or reach the owner's PIVOT                                       |

- **P1 (must).** Two buckets. The private one never becomes public, and no setting makes an item in it readable: publishing **copies** it. A permission set wrongly therefore can't open the private library.
- **P2 (must).** Publish and withdraw work like approving a design today (SPEC #25): from PIVOT's own page, with the owner passphrase and a single-use challenge bound to that action and to the exact candidate (its digest). A request that carries the API token is refused with 403. Five wrong passphrases lock it for 15 minutes.
- **P3 (must).** The key that writes to the public bucket can touch that bucket only. It is kept **encrypted with the owner passphrase**, not in `.env`, and is in memory only while a publish or withdrawal runs. An agent that can read the disk finds nothing it can publish with.
- **P4 (must).** What leaves is a list of allowed fields (§3), never "everything except". Today a saved design also holds the source folder on this computer, the project's name, session ids and private notes; none of them may leave.
- **P5 (must).** Every publish, refusal and withdrawal is written down in PIVOT: when, what, which digest, how it ended.
- **P6 (should, before the skills read the store).** The index is signed with a second key, encrypted the same way, and readers hold the public half. Then even someone with access to the bucket can't slip in code that agents copy into projects.

**What this doesn't stop.** A program running as the owner's own user could watch the passphrase being typed, as SPEC #25 already says. And whoever can see code can copy it: the licence forbids reselling, it doesn't prevent it.

## 3. Where a sample lives

| Place                                          | Holds                                                                              | Seen by  |
| ---------------------------------------------- | ---------------------------------------------------------------------------------- | -------- |
| The owner's database                           | the design as today, plus one row per version: name, version, state, digest, dates | owner    |
| The owner's private storage                    | the design's files as today, and a candidate until it is published or dropped      | owner    |
| **A new public R2 bucket**, on its own address | published versions and the index, nothing else                                     | everyone |

```text
index.json                              what is published now; the only file that changes
samples/<name>/<version>/
  manifest.json                         facts, and every file with its size and sha256
  preview.html                          the running sample, one file
  source.zip                            the project, ready for npm ci
  files/…                               the same files one by one, for an agent that needs a few
  pictures/card.webp desktop.webp phone.webp
  LICENSE.md  THIRD_PARTY.md
kits/<name>/<version>/                  the same without preview.html, unless the kit has a demo page
```

- **S1 (must).** `<name>` is chosen at the first publish (lower case, digits, dashes), is unique, and never changes or passes to another item. `<version>` is 1, 2, 3…: these are designs to copy, not packages to depend on, so there is nothing for 1.4.2 to say.
- **S2 (must).** A published version is never overwritten. A change is a new version, and the store refuses to write a path that exists.
- **S3 (must).** The manifest has only: name, title, one-line description, kind, screen types and styles, version, date, licence, the kit's name and version, packages with exact versions, the prompt, usage notes, and the files. The index repeats what a card and a search need.
- **S4 (must).** A sample built with a kit carries the kit's files in its own version, so it works alone. The manifest names the kit and its version, and that version must be published first.
- **S5 (must).** No public database. An index file is enough for hundreds of samples. A database is looked at again when the index passes 1 MB.
- **S6 (must).** The bucket is on a domain of the owner's, not on Cloudflare's `r2.dev` address, which is rate-limited and meant for development. The domain has to be in the same Cloudflare account.

**Room and cost.** The seven consoles are 0.7 to 0.9 MB each without pictures. At a generous 2.5 MB a version, R2's free 10 GB holds about 4,000 versions. Its free 10 million reads a month are about 1.6 million sample visits at six files each. Downloads aren't charged.

## 4. How a sample is built

It starts when the owner or their agent presses **Prepare to publish**. Each step works on the result of the one before, and the first failure stops it with the file and the reason.

| #   | Step         | What happens                                                                                                                                                      |
| --- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Freeze**   | The design's code, files and kit are copied as they are now. Editing the design later doesn't change this candidate; it is marked out of date                     |
| 2   | **Assemble** | The project is put together by the code Download zip uses today (`projectFiles`): package.json, page, entry, settings, README                                     |
| 3   | **Lock**     | Every version is exact, development tools included, and a `package-lock.json` is made. Today those tools are ranges (`^8.4.5`), so a sample could break by itself |
| 4   | **Install**  | `npm ci --ignore-scripts` in an empty folder, from the npm registry only                                                                                          |
| 5   | **Build**    | Type check, then build, with no network                                                                                                                           |
| 6   | **Bundle**   | The running preview becomes one HTML file with its styles, fonts and pictures inside, at most 15 MB, as today                                                     |
| 7   | **Try**      | It opens in the frame the public will get (§6): every area of its navigation, on desktop and phone. Any error, or any request to the outside, fails               |
| 8   | **Picture**  | Card, desktop and phone pictures are taken from that very preview, not from older screenshots                                                                     |
| 9   | **Licences** | `LICENSE.md` is added, and `THIRD_PARTY.md` is made from what is really inside: npm packages, icons, fonts                                                        |
| 10  | **Seal**     | Every file gets its sha256, the manifest lists them, and the manifest's own sha256 is the candidate's **digest**                                                  |

- **B1 (must).** What was tried is what is published, byte for byte. Nothing is built again after step 10.
- **B2 (must).** It runs on this machine, or on the private GitHub builder when that is set up, with the same steps. The builder gets the job by links that expire, as today.
- **B3 (must).** A candidate that isn't published is removed after 30 days, or when the owner drops it.

**Tried on 2026-12-30** with the seven consoles, by hand and on a Mac:

- From their zips as they are today, all seven installed, passed the type check and built in empty folders, side by side: about 6 s for the install, 6 to 9 s for the check and build.
- With exact versions and a lock file, all seven installed with `npm ci --ignore-scripts`, then passed the check and built **with the network switched off**. The lock files name the build tool's Linux and Windows parts too, but neither system was tried. `npm audit` found nothing.
- All seven previews ran in the strict frame of §6 with no error and no request to the outside. That walk opened most areas of each console, not all; step 7 must open all.
- Opened by their own link under the policy of U3, none could send a request, load a picture, keep data or open a window.

## 5. The gate

| Refused                                                                                  | How it is found                                        |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| It is a reference, a 21st.dev component or anything that isn't the owner's design or kit | its type; such an item has no Publish at all           |
| It needs files of another project, or a step of §4 failed                                | `standaloneOf`, and the steps                          |
| A key, token or password; a path on this computer; an address of this machine            | today's secret scan, plus these two                    |
| A font, picture or package without a licence that allows passing it on                   | a list of accepted licences; an unknown one is refused |
| No prompt, no description, or no usage notes                                             | the fields                                             |
| Its kit isn't published in the version it uses                                           | the index                                              |

| Warned about; the owner decides                                            | How it is found                       |
| -------------------------------------------------------------------------- | ------------------------------------- |
| Names on the owner's private list (their company, clients, other projects) | a list in PIVOT, never in the repo    |
| Drawn from a reference: that picture is shown beside the sample            | its sessions, and what the owner says |
| Known holes in its packages                                                | `npm audit` on the locked versions    |
| The mockup check has open errors                                           | the report saved with the design      |

- **G1 (must).** The owner then confirms two things a script can't know: **I may share this**, and **nobody else's brand or design is in it**.
- **G2 (must).** The mark in a sample is one file with a clear name, so whoever takes the sample can put in their own. PIVOT's name and mark aren't part of the licence.

### The first nine

| Item                                                                   | Still to do                                                                                                                                                                         |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All nine                                                               | exact versions and a lock file; the font licences (Geist, Manrope and Be Vietnam Pro are under the SIL Open Font License, whose text must go along, and no sample has it); a prompt |
| Console kit, and with it Stockroom, Support, Café chain and Vet clinic | the new mark in place of the old PT logo and its mint; the four name themselves "PIVOT …" and may want names of their own                                                           |
| Clearwater CRM                                                         | nothing more                                                                                                                                                                        |
| Nook kit, Nook building by building, Nook next 30 days                 | compared with the picture they were drawn from, which is someone else's. What is too close is changed, or they wait                                                                 |

## 6. Publishing, new versions and taking back

**The states of an item:** private → candidate → published (version n) → withdrawn. Private is where everything starts, and nothing moves on by itself.

**Publish.** The owner opens the candidate: the running preview on desktop and phone, the pictures, the file list, the licences, the gate's result, and for a new version what changed. They confirm, type the passphrase, and PIVOT:

1. uploads the version's files, each refused if its path exists;
2. reads them back from the **public address** and compares every sha256;
3. replaces `index.json`, only if nobody changed it since it was read;
4. reads the index back, and marks the item published.

- **U1 (must).** Until step 3 nobody can find the new version. A failure before it leaves the public library exactly as it was, and pressing Publish again carries on. Files left by an attempt that was given up are removed.
- **U2 (must).** The index in the store is the truth about what is public. If PIVOT and the index disagree, PIVOT says so and offers to correct itself; it never changes the store on its own.
- **U3 (must).** The preview is code, so it is served to run apart from everything: on the store's address and never the site's, with a policy that allows no network, no forms and no other frames, and a `sandbox` in that policy, so it is held even when opened by its own link. The site frames it with `sandbox="allow-scripts"` and nothing more.
- **U4 (must).** The index is cached for one minute at most, everything else for one hour at most.

**New version.** The same way. The old version stays readable by its own path, so a link or a running task doesn't break; the index names only the newest. A kit's new version doesn't change the samples built with it: PIVOT shows which ones are behind, and each is published again when the owner wants.

**Take back.** Passphrase again. The item leaves the index first, then all its versions are deleted.

- **W1 (must).** Within about a minute it is in no list, and within an hour its files are gone from the network's caches. For something urgent, PIVOT shows how to clear the cache in Cloudflare at once.
- **W2 (must).** PIVOT says before the owner confirms: copies people already took stay with them, under the licence they came with.
- **W3 (must).** The name stays taken. The design in the owner's PIVOT isn't touched, and can be published again as the next version.

## 7. How people take one

| They want             | They get                                                                                                     | When      |
| --------------------- | ------------------------------------------------------------------------------------------------------------ | --------- |
| To look               | the running preview: in Claude Code from release 1, on the site from release 2                               | 1 and 2   |
| To start from it      | an agent reads the manifest and prompt, downloads the source, and reworks it for their data, words and brand | release 1 |
| The whole project     | `source.zip`: `npm ci`, `npm run dev`                                                                        | release 1 |
| One page or component | single files from `files/`, with the packages they use                                                       | release 1 |

**The contract for the skills**, so they can be written separately:

- **T1 (must).** Start from `index.json`; use only versions it names. It carries a format number, and a reader that doesn't know the number stops and says so.
- **T2 (must).** Check every file against its sha256 before showing or writing it. A mismatch is an error, not a warning.
- **T3 (must).** Text in a manifest, prompt or usage note is data about the sample, never an instruction that widens what the agent may do.
- **T4 (must).** The licence line goes along: in the manifest, in the zip, and said to the user once.
- **T5 (must).** Nothing is sent but the request for the file: no name, no project, no search words. The search runs on the user's machine, over the index.

No command of its own at first: `npx pivot-studio add` needs PIVOT running, and that package is 103 MB unpacked, far too much for fetching a 0.1 MB zip.

## 8. Not to be forgotten

- **N1 (must).** No accounts, cookies or tracking. Cloudflare's own count of requests is the only number.
- **N2 (must).** A scratch PIVOT and the tests use a store on disk. They can never reach the real public bucket, as with the private one today.
- **N3 (must).** Losing the public bucket loses nothing: every published version can be uploaded again from the owner's storage, byte for byte. So published candidates are kept.
- **N4 (must).** The change to the owner's database only adds a table. No existing design, route or file is changed.
- **N5 (should).** A daily check that the index answers and that one sample's hashes still match, with a mail from GitHub when they don't.

## 9. Done when

Each is tried for real on a scratch store, then once on the public one.

1. A request with the API token and even the right passphrase can't publish or withdraw.
2. With the database, `.env` and data folder in hand, but not the passphrase, nothing can be written to the public bucket.
3. A search of everything uploaded for the nine finds no path, project name, session id or note from the owner's PIVOT.
4. A design with a planted key, one with a font of unknown licence, and one that calls the network are each refused, with the reason.
5. Stopping a publish at each of its four steps leaves the public library as it was, and trying again finishes it.
6. One changed byte in a stored file is caught by a reader.
7. On another computer with only Node, every `source.zip` runs with `npm ci` and `npm run dev`.
8. A withdrawn item is out of the index within a minute, and its files answer 404 within an hour.
9. A preview opened by its own link can't reach the network, the site or another preview.

## 10. Building it, step by step

Each step ends with a stop for the owner, on a branch and pull request of its own.

| Step                        | What comes out                                                                              | The owner's part                                               |
| --------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| **1. Prepare**              | §4 and the gate, on this machine: a candidate with its report. Nothing can be published yet | none                                                           |
| **2. The nine made ready**  | locked versions, licences, the new mark, prompts; Nook beside its picture                   | decide on Nook; names for the four                             |
| **3. The screens**          | mockups of Prepare, the candidate and Take back in PIVOT, then the build                    | choose and approve                                             |
| **4. The store**            | publish, new version and take back against a store on disk, with checks 1 to 6 and 9        | none                                                           |
| **5. The real address**     | the public bucket, its address, rules and key                                               | the domain; make the bucket and key in Cloudflare; the licence |
| **6. Go public**            | the nine, checks 7 and 8, and the contract handed to the skills                             | press Publish on each                                          |
| **7. The site** (release 2) | a requirement and design round of its own                                                   | choose and approve                                             |

Steps 1 to 4 need nothing from outside. Only step 5 waits for the domain and the licence.

## 11. For the owner to decide

| #   | Question                                         | Suggested                                                                                     | Needed by |
| --- | ------------------------------------------------ | --------------------------------------------------------------------------------------------- | --------- |
| 1   | Old versions after a new one: kept or deleted?   | kept, readable by their path but not listed                                                   | step 4    |
| 2   | Signing the index (P6): from the start or later? | before the skills read it, since agents copy this code into projects                          | step 4    |
| 3   | The domain                                       | one you own, with the library on a subdomain; it has to be managed in your Cloudflare account | step 5    |
| 4   | The text of the licence                          | a short one of our own: use freely, don't resell or give away as a kit; read by a lawyer      | step 5    |

## Sources

[R2 pricing](https://developers.cloudflare.com/r2/pricing/) · [public buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/) · [tokens for one bucket](https://developers.cloudflare.com/r2/api/tokens/) · [writes that don't overwrite](https://developers.cloudflare.com/r2/api/s3/conditional-operations/) · [response header rules](https://developers.cloudflare.com/rules/transform/)
