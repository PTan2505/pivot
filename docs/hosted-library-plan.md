# PIVOT as a public library and a set of skills

Written on 2026-12-27 and set aside while the skills were improved. Taken up again on 2026-12-30: the answers under "Decided" are the owner's, from both days. Changed later on 2026-12-30: the owner asked for accounts, few filters, a prompt per item and copy buttons that count, after 21st.dev. **Status (2026-12-31): approved on 2026-12-30; steps 1 to 4 are done and on `dev`. The site runs on the owner's computer only. Everything of step 5 that needs no account of the owner's is built too; what waits for them is in [hosted-library-review.md](hosted-library-review.md). Nothing is public.** What the library must do in detail is in [hosted-library-requirements.md](hosted-library-requirements.md). It changes decisions #3 (local only), #50 (the landing page) and #53–#54 (skills), and the external search of §18 in [SPEC.md](SPEC.md).

## What it becomes

A public site shows the owner's projects, components and kits running, to everyone. A visitor filters by type, primary colour and style, signs in, and copies a prompt; their agent then builds exactly that design with the features they ask for. The owner has a side of their own to publish and to see what is copied.

Apart from that, someone who wants to design with PIVOT adds one set of skills to the tool they already use: no app and no key. Only the library asks for an account, and it is the same one as on the site. The skills work on their own: they design, check their own mockups and show them on a page on the user's machine, where the user compares versions, pins notes and picks one.

Everything taken from others (reference screenshots, third-party components) stays the owner's private library and is never part of the public one.

## Decided

| Question                       | The owner's answer                                                                                                                                                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What "hosted" means            | A public library to view and copy from, plus the skills. No design sessions on the web (again 2026-12-30)                                                                                                                             |
| Accounts                       | Two sides: ordinary users, and the owner to manage. Copying needs one, on the site and **in the plugin** (2026-12-30; before that, none)                                                                                              |
| Filters                        | Type of site, primary colour, style and the like, but few (2026-12-30)                                                                                                                                                                |
| What an item holds             | Its files, its build and a prompt that gives the same design with the user's own features (2026-12-30)                                                                                                                                |
| Code, prompt and command       | Never shown on the site. Buttons copy the prompt, the command or a component's code, or download the project; every copy by a user is counted (2026-12-30, widened the same day: more ways than the prompt, as long as they are easy) |
| The model to follow            | What 21st.dev does (2026-12-30)                                                                                                                                                                                                       |
| Order                          | The skills first. Then **both** the site and the samples inside Claude Code, together (settled 2026-12-30)                                                                                                                            |
| Tools                          | Claude Code first. Cursor, Codex and Claude on the web come later (changed 2026-12-30, after first asking for all three together)                                                                                                     |
| Reviewing mockups              | A page on the user's machine: compare, try, pin notes, pick a version (2026-12-30)                                                                                                                                                    |
| The site                       | One site: a short introduction with the install line, straight into the library, in Titanium. It replaces the landing page (2026-12-30)                                                                                               |
| What is published first        | The seven sample consoles and the two kits (2026-12-30)                                                                                                                                                                               |
| References from other sites    | The owner's only. Users never see them                                                                                                                                                                                                |
| Third-party components         | The owner's only, open source ones included                                                                                                                                                                                           |
| Who adds to the library        | Only the owner                                                                                                                                                                                                                        |
| Price                          | Free                                                                                                                                                                                                                                  |
| The npm version                | Kept, not promoted                                                                                                                                                                                                                    |
| Licence of the owner's designs | Free to use, not to resell (see "The licence")                                                                                                                                                                                        |
| When the library lacks one     | The agent says so and works from the skills' rules. No web search, no third-party catalogues                                                                                                                                          |

## Where it stands (2026-12-31)

| Step                    | State                                                                                                                                                                                                |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Prepare a design     | Done, on `dev` (SPEC §26)                                                                                                                                                                            |
| 2. What goes in first   | Every design can be prepared. Seven projects stand on one core, saved in My designs as **Console core**, which has a demo page. Still open: the owner reads the prompts, and decides on Nook (below) |
| 3. The design           | Approved: design session `a0085eb8`, round 3 version 1, "One PIVOT, the account decides"                                                                                                             |
| 4. The site, here       | Done, on `dev`: `pnpm library:start` ([apps/library/README.md](../apps/library/README.md))                                                                                                           |
| **5. The real address** | **Next.** Its parts are under "Step 5" below                                                                                                                                                         |
| 6. Go public            | After step 5                                                                                                                                                                                         |

- **The owner's rule for the interface:** the same as PIVOT's own console, one UI and UX for everyone, where an account's rights only take functions away.
- **Eight items are candidates,** not nine: the seven projects and Console core, which took the place of both old kits. The kits stay in My designs and aren't published. The other saved designs aren't the owner's alone to give away, so landing pages and components for the library will be new work.
- **Nothing of this is released:** npm has 0.15.2 and the plugin is at 0.26.0; `dev` holds 0.16.0 and 0.27.0.

## Step 5: the real address

The same site on Cloudflare, closed to the public. Nobody but the owner creates an account, a key or an app at Google, GitHub or Cloudflare, or types a secret.

**The owner's part, first:**

1. **A domain** for the site, managed in their Cloudflare account, and a second host for the previews that shares no cookies with it.
2. **Cloudflare:** the Worker, a D1 database, two new buckets (files private, media public) and a KV namespace. Not PIVOT's bucket, and no key that opens both (S1).
3. **A sign-in app at GitHub and one at Google,** each with the address `https://<site>/auth/<github or google>/callback`.
4. **The texts:** LICENSE.md (use it freely, don't resell or share it as itself), terms and privacy. Drafts can be written for them; a lawyer should read the final ones before step 6. The licence goes into PIVOT's settings and the designs, never into this repository.

**Built on 2026-12-31,** without any of it being put online:

1. [The guide](hosted-library-guide.md) for the owner's part, screen by screen.
2. The real address's settings: one file on the owner's computer, `~/.pivot-library/site.env` (from `apps/library/site.env.example`), and `pnpm library:deploy`, which checks them, makes the configuration and asks before it sends anything. `--check` sends nothing. The domain and the account numbers stay out of this public repository.
3. **Settings › Public library** in PIVOT: the licence text and the private names. All eight designs are prepared again after the final text is saved.
4. The nightly backup (S6): one SQL file a day in the private bucket, kept 14 days, put back with one command. Tried: a database filled from the file was the same row for row.
5. Terms and Privacy as pages (`/terms`, `/privacy`) beside the footer's dialogs, and the address to write to for a blocked account. Drafts, for a lawyer to read. A draft licence is on the owner's Desktop, not here.
6. "Copy command" fetches `pivot-take` from the site itself, so npm isn't needed.
7. The library is closed unless its settings open it (`OPEN=1`): only the owner gets past the sign-in, and everyone else reads "Not open yet".

Left for step 6: the site's address in the plugin. Until the library is open the plugin names none.

**Then check on the real address:** all of [Done when](hosted-library-requirements.md) again, sign-in with real accounts, Claude Code itself (so far its protocol was used by script), Safari and Firefox, a slow phone (2.2 s to a design's main picture here; good is 2.5 s), and the free plan's 10 ms of computing for each sign-in.

## Left for the owner to decide

- **Nook, next 30 days:** the layout first drawn was too close to the picture it came from. A look of its own was drawn; which one is published is not decided.
- **The prompts (I4):** Clearwater CRM's was tried by three agents, who built a bicycle workshop, a recruiting agency and a food bank. Does the owner recognise them as the same design? How many trials do the other seven get?
- **Copied designs on another computer** (check 9): every project was built in an empty folder on this one, not elsewhere.

## The two parts

**The library** is planned here and in the [requirements](hosted-library-requirements.md): the two sides, the fields, the prompt, copying and counting, publishing, and six steps to get there.

**The skills** are improved separately (the owner, 2026-12-30), so this plan no longer has steps for them. What was found while planning, for whoever takes that up:

- The craft files, house styles, mockup check, task scripts and reviewer need no PIVOT. The flow does: `pivot:design` names PIVOT's tools about 50 times, `pivot:redesign` about 25, and a hook tells everyone at the start of a session to run the app.
- `preview.mjs` already compares versions and takes pinned notes, but reads the versions from PIVOT and sends the notes back there. Without the app it needs a folder to read from and a way to hand the notes to the agent.
- Cursor and Codex document the same `SKILL.md` folders and plugins of their own; Claude on the web takes a zip and may not be able to run the mockup check. None of the three has been tried.

## One core under every project

Decided by the owner on 2026-12-31: one core instead of a kit per family, simple components that take as many attributes as possible, and a copy that carries only the files its project uses. No project is published before it has moved.

| Folder        | Holds                                                                                                           |
| ------------- | --------------------------------------------------------------------------------------------------------------- |
| `core/ui`     | One component per file with its own stylesheet: button, field, menu, date picker, table, dialog, drawer, charts |
| `core/blocks` | The frame in pieces that compose: sidebar, top bar, list card, panes, settings, sign-in                         |
| `core/lib`    | Text, dates, motion, store, router                                                                              |
| The project   | `theme.css` (the look), `parts/` (only this trade needs it), `pages/`, `data/` (sample data and business rules) |

Rules:

1. A project imports core; core never imports a project.
2. Core holds no colours and no business rules. The look comes from `theme.css`.
3. A small difference is a theme variable. A different kind is a variant, about four at most. A different structure is written in the project's `parts/`.
4. Something enters core once two projects need it.
5. After a change in core, every project is rebuilt and its pictures compared before anything is saved.
6. Every component takes the same few props (`variant`, `size`, `tone`), its element's own attributes, `className` and `style`; reads its own CSS variables, which fall back to the theme's (`--button-radius`); takes content, not switches, for what goes inside; and is right with nothing set.
7. No class name that Tailwind also defines: a project that has Tailwind would draw the part differently.

The mockup decides first and core serves it, so that projects don't start to look alike.

A copy is found by following the imports from the project's entry. It is installed and built in an empty folder and compared with the approved pictures. Its prompt names the other core components and how to get them.

Order, stopping for the owner after each:

1. Core from the Console kit, the file filter, proved on Support. Built on a working copy on 2026-12-31; the owner said to go on.
2. Stockroom, Café chain, Vet clinic. Built on a working copy on 2026-12-31; the owner said to go on. The same core serves all four consoles; what they needed was added to it: a frame with the places in a bar and one in a rail, menus with pictures, a text size and dialogs that can go to another page.
3. The two Nook projects, with their data, rules and rooms moved out of the Nook kit. Built on a working copy on 2026-12-31; the owner said to go on. Both now stand on the core alone, and what only a coworking business needs went into each project. The core gained a combobox, radio buttons, a column chart and tips, and a form's refusal goes once its field is put right.
4. Clearwater CRM, with its menus opening beside their button. Built on a working copy on 2026-12-31; the owner said to go on. The core gained what is wrong said under each field, a dialog without buttons, pictures in menus, days that are soft in a calendar, and drafts that are kept.
5. The new versions replace the saved ones in My designs, only on the owner's yes. Both old kits are kept. Done on 2026-12-31, and Console core got its demo page (`src/demo`, five pages) the same day. A project built with the core doesn't take the demo along.

## The site

It is a new app, `apps/library`, and not `apps/site` grown larger: a short introduction with the install line for visitors, then the library. An item's page shows it running, on desktop, tablet and phone, with **Copy prompt** and no code. Its interface is the PIVOT app's own, in Titanium. In step 6 it replaces `apps/site`, today's landing page with its 3D story; the owner chose to go straight into the library.

## The licence

The owner's designs, components and design systems may be used, not resold:

- **Allowed:** use, change and ship them in any product, personal, commercial or for a client, without credit.
- **Not allowed:** sell, sublicense or give them away as themselves, changed or not: in a component library, a template, a UI kit, a theme shop or a generator that offers them.

What follows from that:

- This is not an open source licence, and the site must not call it one. PIVOT's code and its skills stay MIT.
- **The designs never live in the MIT repository.** They are kept in the site's own storage with their own licence file, so nobody can read MIT onto them.
- The licence travels with each copy: a short notice at the top of copied code, a line at the end of a copied prompt, and a file in the project.
- An existing text to start from: MIT with the Commons Clause, or a short licence of our own that says the two points above in plain words. The Commons Clause only speaks of selling, so giving the kit away needs its own sentence. A lawyer should read the final text.

## References, now for the owner only

The trial of 2026-12-27 proposed five layouts for a console, and three were marketing pages about software. Real app screens sit behind a login, so a web search finds the page that sells them. This still matters to the owner's own sessions:

1. Each reference says what it shows (**app screen**, marketing page, docs, sign-in…) and which **parts** can be learned from it.
2. The search asks by kind and part. For a console a marketing page is left out, not ranked lower.
3. Three to six that fit, and an honest "none yet" otherwise. No web search, no third-party catalogues.
