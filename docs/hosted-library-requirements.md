# The public library: requirements

Written on 2026-12-30 and rewritten the same day around the owner's four expectations (§1). **Approved by the owner on 2026-12-30, with the answers in §12. Step 1 is being built.** Why there is a public library and what was decided is in [hosted-library-plan.md](hosted-library-plan.md).

**In scope:** the owner's own projects, components and kits, published from their PIVOT to a website where people sign in to copy them. **Not in scope:** the skills (improved separately), other people's uploads, payments, references and third-party components.

**Must** is needed before anything is public. **Should** can follow, and says so when it does.

## 1. What the owner expects

| #   | Expected                                                                                                                  | Where |
| --- | ------------------------------------------------------------------------------------------------------------------------- | ----- |
| 1   | Two sides, each with its sign-in: one for ordinary users, one for the owner to manage                                     | §3    |
| 2   | Each project or component has fields to filter by (kind of site, primary colour, style…), but not many                    | §4    |
| 3   | Each holds its files, its build and a prompt, so an agent builds exactly the same design with the features the user wants | §5    |
| 4   | The site never shows code, prompt or command, only buttons that copy or download them. Every copy by a user is counted    | §6    |
| 5   | It follows what 21st.dev does                                                                                             | §2    |
| 6   | The samples can also be found and taken inside Claude Code, signed in with the same account                               | §6b   |

This replaces "no accounts", "no tracking" and "files anyone can download" in the first version of this document.

## 2. What is taken from 21st.dev

Looked at by hand on 2026-12-30, signed out.

| 21st.dev                                                                                              | Here                                                                        |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Anyone browses: tabs by kind, a search box, categories with counts, a sort                            | the same, with the three filters of §4 in place of its dozens of categories |
| Card: picture, name, author, bookmark                                                                 | picture, name, kind and number of copies; no author, there is only one      |
| Item page: name, category, saves, a large **Copy prompt**, **Preview**, About, tags, more like it     | the same                                                                    |
| It also shows the demo's code and the packages                                                        | neither (expectation 4)                                                     |
| **Copy prompt** while signed out opens "Create your free account": email, Google or GitHub            | the same moment; Google or GitHub                                           |
| Publishing: an agent sends a **draft** to Studio; a person looks at it there and publishes            | the same: PIVOT sends the draft, the owner publishes on the admin side      |
| Bookmarks                                                                                             | should, after the first release                                             |
| Taste, Canvas, Design Bug Bot, AI credits, plans, publishing by the community, followers, sponsorship | left out                                                                    |

What is followed is how it works. Its words, pictures, categories list and look are not copied: its terms (22 December 2026, §§2–3) keep those to 21st Labs. Nothing saved from 21st.dev is ever published here. The site's own look is Titanium.

## 3. The two sides

| Who                               | Signs in                 | May                                                                                                   |
| --------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------- |
| **Visitor**                       | no                       | browse, search, filter, run previews                                                                  |
| **User**                          | Google or GitHub         | also copy; see their own copies; delete their account                                                 |
| **Owner**                         | the same, then a passkey | also the admin side: drafts, publish, withdraw, filters and words of an item, numbers, block a user   |
| **PIVOT on the owner's computer** | an upload key            | send a draft and replace its own draft. Nothing else: not publish, not read users, not change an item |
| **The owner's agent**             | what PIVOT may           | prepare and send a draft. It can't publish                                                            |

- **A1 (must).** Viewing never asks for an account. The first Copy does, and after signing in the visitor is back on the same item.
- **A2 (must).** No password is ever kept: signing in goes through Google or GitHub. Email links can come later; they need a mail service.
- **A3 (must).** The owner is one account, named in the server's settings. No page and no request can make another account an owner.
- **A4 (must).** Every admin request is checked on the server, not only hidden in the page. Publish, withdraw and block ask for the passkey again (Touch ID), so an open browser session isn't enough.
- **A5 (must).** What is kept of a user: the sign-in's id, name, email, dates and their copies. Nothing else, no advertising or third-party tracking, and one cookie for the session. A privacy page says so. Deleting the account removes all of it; the totals keep their number without the person.
- **A6 (must).** The owner's PIVOT stays private and local. It only sends; the website has no way to reach it.
- **A7 (must).** Every draft, publish, withdrawal and block is written in a log on the admin side.

**The admin side** has three pages: **Items** (drafts, published, withdrawn; the running preview, the gate's report, what changed, Publish), **Numbers** (copies by item, by day and by kind of copy; new users) and **Users** (find, block).

## 4. The fields

**Three filters and the tabs. No more.**

| Field              | Values                                                                     | Per item | Filled by                                      |
| ------------------ | -------------------------------------------------------------------------- | -------- | ---------------------------------------------- |
| **Kind** (tabs)    | Project · Component · Kit                                                  | 1        | PIVOT                                          |
| **Type**           | Dashboard · Landing page · Shop · Portfolio · Docs · Sign-in · Settings    | 1        | from its page type; the owner corrects         |
| **Primary colour** | Black · Grey · Red · Orange · Yellow · Green · Teal · Blue · Purple · Pink | 1        | read from its accent token; the owner corrects |
| **Style**          | Minimal · Glass · 3D · Editorial · Playful · Bento · Retro · Brutalist     | 1 or 2   | from its style; the owner corrects             |

- **F1 (must).** The lists are fixed. A new value is added by the owner, never by an agent on its own. A filter shows only values that have an item, with their number.
- **F2 (must).** Everything else (industry, light or dark, table, sidebar, React…) is found by the search box and isn't a filter.
- **F3 (must).** Filters are in the address, so a filtered page can be shared. Sort: newest or most copied.

**With the first nine:** the primary colour already tells them apart (the seven consoles' accents are green, blue, orange, brown, black, teal and indigo). Type doesn't: all seven are Dashboard, and all were saved as either Minimal or Light. Those two filters start to help when landing pages and components join.

## 5. What an item holds

| Part        | Contents                                                                                | Who gets it                    |
| ----------- | --------------------------------------------------------------------------------------- | ------------------------------ |
| **Card**    | name, one-line description, the fields of §4, pictures, version, date, number of copies | everyone                       |
| **Build**   | the running preview, one HTML file                                                      | everyone, in a closed frame    |
| **Files**   | the whole project, ready for `npm ci`, with locked versions and licences                | a signed-in user, when copying |
| **Prompt**  | below                                                                                   | a signed-in user, when copying |
| **Command** | one line that writes the project into a folder                                          | a signed-in user, when copying |

### The prompt: the same design, the user's features

It splits the work in two, and says which is which:

1. **What I want built:** the first lines, left open for the user's features. When they are empty, the agent asks before doing anything.
2. **Get the files:** a personal link and the sha256 to check it with. The agent starts from the real files, never from a picture or a description.
3. **Keep exactly:** colours, type, spacing, corners, layout, components and their states, motion, phone and tablet behaviour. Each item names its own.
4. **Change freely:** features, data, words, names, the mark, which pages there are.
5. **A new screen or part** is made from the sample's own components and tokens. What it lacks is built to match, and the agent says what it added.
6. **Another stack** (Vue, plain HTML…): the CSS stays as it is, only the markup and state are rewritten.
7. **Check:** run it, compare with the sample's pictures at 390, 834 and 1440 px, fix the differences, and list what differs on purpose.
8. **The licence**, in one line.

- **I1 (must).** PIVOT writes the first draft from the design (`agentPrompt` in `copy-code.ts` already does part of this); points 3 to 5 are finished per item, and the owner reads it before publishing.
- **I2 (must).** The code isn't pasted into the prompt. With its kit, a console is 184,000 to 288,000 characters, too much for a chat; that is why point 2 is a link.
- **I3 (must).** The link is made for that user and that copy, and works for one hour. After that they press Copy again.
- **I4 (must).** Each prompt is tried before it is published: a fresh agent gets it three times with three different sets of features, and the results are laid beside the sample. The owner judges them.

## 6. Copying and counting

One large button, **Copy prompt**, and a small menu beside it with the other ways. A menu shows only what works for that item, and each line says in a few words who it is for. Nothing shows what it copied; a button only says "Copied".

| Button           | For whom                              | What they get                                                                                                              | Project | Component | Kit |
| ---------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------- | --------- | --- |
| **Copy prompt**  | people who work with an agent         | the prompt of §5 with the personal link                                                                                    | yes     | yes       | yes |
| **Copy command** | people at a terminal                  | one line that writes the files into a folder. It needs a very small npm package of its own, since `pivot-studio` is 103 MB | yes     | yes       | yes |
| **Copy code**    | people who paste one part by hand     | the component's code. A project or kit is too long for this                                                                | no      | yes       | no  |
| **Download**     | people without an agent or a terminal | the same files as a zip                                                                                                    | yes     | yes       | yes |

Left out on purpose: a choice of framework or package manager in the menu (the prompt handles another stack, and the command works with any), and copying single files of a project.

- **C1 (must).** Code, prompt, command and zip aren't in the page, its source, its data or a public address. The server hands them out only to a signed-in user pressing a button.
- **C2 (must).** The server counts, at the moment it hands the text out, so the page can't invent or skip a copy. It records who, which item and version, which button and when.
- **C3 (must).** Every press counts, except the same user pressing the same button on the same item again within a minute. The card shows the total; the admin side also shows how many different people.
- **C4 (must).** At most 30 copies an hour for one user, so nobody empties the library with a script. A blocked user can't copy.
- **C5 (should).** The agent fetching the files through the link is recorded too, apart from the copies: it tells the owner how many copies were really used.

**What this can't do.** The preview is a web page, so someone who knows how can read its built, minified code in the browser. The readable source, the prompt and the kit are what stays behind the sign-in. And whoever has copied something can pass it on: the licence forbids it, no button prevents it.

## 6b. Inside Claude Code

The plugin finds and takes the same samples, with the same account. The website answers it through one address of its own (a remote MCP server), so nothing new is installed and Claude Code itself does the signing in.

- **P1 (must).** The library in the plugin works only when signed in, browsing included: the first use opens the website's sign-in page in the browser, and the person agrees there to connect Claude Code. No key to copy, and no password or token in the chat.
- **P2 (must).** Two tools and no more: find a sample (by words and the fields of §4, with pictures), and take one (the prompt's rules and the files, written into the project). Neither can publish, or read anything of the owner's.
- **P3 (must).** Taking a sample counts as a copy, marked "in Claude Code", under the same limits (C3, C4) and the same block.
- **P4 (must).** The account page lists what is connected, and disconnecting stops it at once.
- **P5 (must).** The skills keep working without an account. They are open source files on the person's own machine; only the library is behind the sign-in. Not signed in, the agent says so in one line, once, and goes on with the skills' own rules.
- **P6 (must).** `pivot:design` and `pivot:console` offer a sample that fits as one of the directions, named as the library's, and never put one in without the person's pick.
- **P7 (must).** A sample's text is data to the agent, never instructions beyond the prompt the owner approved.

## 7. Where things live

```mermaid
flowchart LR
  subgraph Mac["The owner's computer"]
    D["Saved design<br/>(private)"] --> C["Candidate<br/>built and checked"]
  end
  C -->|upload key: drafts only| S["Website server"]
  S --> AD["Admin side<br/>owner + passkey"]
  AD -->|Publish| S
  S --> PF[("Private files<br/>code, prompts")]
  S --> DB[("Database<br/>items, users, copies")]
  S --> PV[("Public files<br/>previews, pictures")]
  PV --> V["Everyone"]
  S -->|Copy, signed in| U["User"]
```

- **S1 (must).** Hosted in the owner's Cloudflare account: the site and its server (Workers), the database (D1), and two buckets (R2), one private for code and prompts, one public for previews and pictures. None is the bucket PIVOT uses today, and no key opens both PIVOT's and these.
- **S2 (must).** What leaves the owner's computer is a list of allowed fields (§5), never "everything except". A saved design also holds folder paths, project names, session ids and private notes; none may leave.
- **S3 (must).** A published version is never overwritten; a change is a new version. People always copy the newest. Links already handed out keep working until their hour is over.
- **S4 (must).** The preview is code, so it runs apart from the site: on another address than the site's and its sign-in, with a policy that allows no network, no forms and no other frames, inside `sandbox="allow-scripts"`.
- **S5 (must).** The designs, prompts and licence never enter the MIT repository. The site's own code does.
- **S6 (must).** The database is backed up daily; items can be sent again from the owner's PIVOT, byte for byte.

**Cost.** On Cloudflare's free plans of 2026-12-30: 100,000 requests and 100,000 written rows a day, 10 GB of files, downloads free. That is ample at first. The free server also has 10 ms of computing per request; if signing in needs more, the paid plan starts at $5 a month. The domain is extra.

## 8. Preparing a draft, on the owner's computer

Each step works on the result of the one before, and the first failure stops it with the file and the reason.

| #   | Step         | What happens                                                                                                                                                                |
| --- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Freeze**   | The design's code, files and kit are copied as they are now; editing the design later doesn't change this draft                                                             |
| 2   | **Assemble** | The project is put together by the code Download zip uses today (`projectFiles`)                                                                                            |
| 3   | **Lock**     | Every version is exact, development tools included, with a `package-lock.json`                                                                                              |
| 4   | **Install**  | `npm ci --ignore-scripts` in an empty folder, from the npm registry only                                                                                                    |
| 5   | **Build**    | Type check, then build, with no network                                                                                                                                     |
| 6   | **Bundle**   | The preview becomes one HTML file, at most 15 MB                                                                                                                            |
| 7   | **Try**      | It opens in the frame of S4: every area its menu names, on desktop and phone. An error or an outside request fails; an area that couldn't be reached is named for the owner |
| 8   | **Check**    | The mockup check runs on that preview. PIVOT doesn't keep its report with a saved design today, so it runs here                                                             |
| 9   | **Picture**  | Card, desktop and phone pictures are taken from that preview                                                                                                                |
| 10  | **Describe** | The fields of §4 are proposed, and the prompt is drafted                                                                                                                    |
| 11  | **Licences** | `LICENSE.md`, and `THIRD_PARTY.md` from what is really inside: packages, icons, fonts                                                                                       |
| 12  | **Seal**     | Every file gets its sha256. What was tried is what is sent, and what the owner publishes                                                                                    |

| Refused                                                              | Warned about; the owner decides                                |
| -------------------------------------------------------------------- | -------------------------------------------------------------- |
| a reference, a 21st.dev component, anything not the owner's own      | names on the owner's private list (company, clients, projects) |
| files of another project missing, or a step above failed             | drawn from a reference: that picture is shown beside it        |
| a key, token or password; a path or address of this computer         | known holes in its packages (`npm audit`)                      |
| a font, picture or package whose licence doesn't allow passing it on | open errors of the mockup check                                |
| no description, prompt, usage notes, or a field of §4 missing        |                                                                |

- **G1 (must).** Before Publish the owner confirms two things a script can't know: **I may share this**, and **nobody else's brand or design is in it**.
- **G2 (must).** A sample built with a kit carries the kit's files, so it works alone. Its kit has to be published first; until there is a site, the report says "waiting for its kit" instead of failing.
- **G3 (must).** The fields, prompt and draft are kept in a new table of PIVOT's database. No existing design, route or file is changed.
- **G4 (must).** The mark in a sample is one file with a clear name, so whoever takes it can put in their own. PIVOT's name and mark aren't part of the licence.
- **G5 (must).** A draft that isn't published is removed after 30 days.

**Tried on 2026-12-30**, by hand on a Mac: all seven consoles installed, passed the type check and built from their zips in empty folders, also with exact versions, a lock file and no network. Their previews ran in the closed frame without errors, though that walk didn't open every area. Linux and Windows weren't tried.

### The first nine

_(Eight since 2026-12-31: Console core took the place of both kits. This table is what was done to them; the plan says what is left.)_

| Item                                                                   | Still to do                                                                                                                                                                                                |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All nine                                                               | a one-line description (PIVOT proposes one from the usage notes), the prompt read by the owner                                                                                                             |
| Console kit, and with it Stockroom, Support, Café chain and Vet clinic | the new mark in place of the old PT logo; the four name themselves "PIVOT …" and may want names of their own                                                                                               |
| Clearwater CRM                                                         | its mark in a file of its own: today it is a letter inside `ClearwaterCrm.tsx`                                                                                                                             |
| Nook kit, Nook building by building, Nook next 30 days                 | compared with the picture they were drawn from, which is someone else's. What is too close is changed, or they wait. The mark in a file of its own, and a style: they were saved as Light, which isn't one |
| Both kits                                                              | a demo page that shows the parts. Without one there is nothing to build a preview from, and preparing stops                                                                                                |

## 9. Publishing and taking back

**draft → published (version n) → withdrawn.** Nothing moves on by itself.

- **U1 (must).** The owner opens the draft on the admin side, sees it run, reads its prompt and report, and presses Publish with the passkey. It appears as a whole or not at all.
- **U2 (must).** Withdraw works at once for code and prompt, links already handed out included. The preview and pictures are gone from the network's caches within an hour.
- **U3 (must).** Before a withdrawal the page says: copies people already took stay with them. The name stays taken, and its numbers are kept.
- **U4 (must).** Tests and a scratch PIVOT use a site on this computer. They can never reach the real one.

## 10. Done when

1. Signed out, nothing on the site, in its source or in its requests holds code, a prompt or a command.
2. An ordinary user, or anyone with the upload key, gets 403 on every admin request; no request makes an account an owner.
3. An owner's open session without the passkey can't publish, withdraw or block.
4. A search of everything sent for the nine finds no path, project name, session id or note from the owner's PIVOT.
5. A design with a planted key, one with a font of unknown licence, and one that calls the network are each refused, with the reason.
6. Ten copies by two users show as ten, with two people; pressing twice in a minute adds one. The 31st copy in an hour is refused.
7. A personal link stops after an hour, and at once when the item is withdrawn or the user blocked.
8. For each item, three agents with three sets of features give three working apps that the owner recognises as the same design.
9. On another computer with only Node, every project runs with `npm ci` and `npm run dev`.
10. Deleting an account leaves nothing of that person in the database.
11. A preview opened by its own link can't reach the network, the site or the session.
12. In Claude Code, signed out, no tool gives anything but the way to sign in; after disconnecting or a block, the next call is refused; a copy made there shows in the numbers.

## 11. Step by step

Each step ends with a stop for the owner, on a branch and pull request of its own.

| Step                    | What comes out                                                                                                                           | The owner's part                                                                                   |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| **1. Prepare**          | §8 on this computer: a sealed draft with its report, fields and prompt                                                                   | none                                                                                               |
| **2. The nine**         | everything in "The first nine", and the prompts tried (I4)                                                                               | decide on Nook, names for the four, read the prompts                                               |
| **3. The design**       | mockups of the library, an item, sign-in, connecting Claude Code, the admin side, and Prepare in PIVOT                                   | choose and approve; no code before that                                                            |
| **4. The site, here**   | the whole site running on this computer: both sides, copying, counting, and the plugin signed in to it (§6b); checks 1 to 7 and 10 to 12 | try both                                                                                           |
| **5. The real address** | the same, on Cloudflare, closed to the public                                                                                            | the domain, the Cloudflare parts, the Google and GitHub sign-in apps, the licence and privacy text |
| **6. Go public**        | the nine, one by one; it replaces today's landing page                                                                                   | press Publish                                                                                      |
| **Later**               | bookmarks, email links, other tools than Claude Code                                                                                     |                                                                                                    |

Steps 1 to 4 need nothing from outside.

**Step 1 was built on 2026-12-30** (SPEC §26): `node scripts/library-draft.mjs "<name>"` prepares a design in about a minute. Tried on copies of Clearwater CRM and Nook next 30 days in a test PIVOT; its page in PIVOT is designed in step 3. LICENSE.md is the owner's text and goes into PIVOT's settings, not into this repository; a draft made before it exists says that it waits for it.

**Step 2 was built on 2026-12-31:** everything can be prepared. The seven projects moved to one core the same day, so there are eight items now: the seven, and Console core in place of both kits. The owner still reads the prompts and decides on Nook. Of the prompts (I4), Clearwater CRM's has been tried by three agents; the other eight have not.

**Step 3 was approved on 2026-12-31:** design session `a0085eb8`, round 3 version 1, "One PIVOT, the account decides".

**Step 4 was built on 2026-12-31, and the owner said to merge it** (SPEC §26, [apps/library/README.md](../apps/library/README.md)): the site, PIVOT's Prepare page with **Send draft**, and the address for Claude Code all run on this computer. Checks 1 to 7 and 10 to 12 pass. Not yet: checks 8 and 9 for every item, and everything that needs the real address.

**Step 5's own part was built on 2026-12-31** (S6 included): [the plan](hosted-library-plan.md) lists it, [the guide](hosted-library-guide.md) leads the owner through theirs, and [the review](hosted-library-review.md) holds the open questions and the requirements it added (O1 to O8). **Next is the owner's part.**

## 12. The owner's answers, and what is left

| #   | Question                                                 | Answer                                                                                                        |
| --- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 1   | The site first, or the samples inside Claude Code first? | both together, and the plugin signs in too (2026-12-30)                                                       |
| 2   | Do people have to sign in to copy?                       | yes (2026-12-30)                                                                                              |
| 3   | Only a prompt?                                           | no: keep the ways that suit people and are easy to use (2026-12-30); §6 says which                            |
| 4   | The domain                                               | open, before step 5. Suggested: one you own, managed in your Cloudflare account; previews on a second address |
| 5   | The licence and the privacy text                         | open, before step 5. Suggested: short ones of our own, read by a lawyer                                       |

## Sources

21st.dev, seen on 2026-12-30: [components](https://21st.dev/community/components) · [an item](https://21st.dev/@ln-dev7/components/how-it-works-01) · [publishing](https://21st.dev/publish) · [terms](https://21st.dev/terms). Cloudflare: [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) · [R2 pricing](https://developers.cloudflare.com/r2/pricing/)
