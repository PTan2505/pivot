# PIVOT as a public library and a set of skills

Written on 2026-12-27 and set aside while the skills were improved. Taken up again on 2026-12-30: the answers under "Decided" are the owner's, from both days. Changed later on 2026-12-30: the owner asked for accounts, few filters, a prompt per item and copy buttons that count, after 21st.dev. **Status: approved by the owner on 2026-12-30. Step 1 is built and waits for the owner to look at it; nothing is public.** What the library must do in detail is in [hosted-library-requirements.md](hosted-library-requirements.md). It changes decisions #3 (local only), #50 (the landing page) and #53–#54 (skills), and the external search of §18 in [SPEC.md](SPEC.md).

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

## Where it stands (2026-12-30)

- **Approved on 2026-12-30:** the requirements and step 1. People sign in to copy; the site and the samples inside Claude Code come together, and the plugin signs in too; besides the prompt there are the other easy ways to take a sample ([requirements](hosted-library-requirements.md), §6 and §6b).
- **Next:** the owner sees the first sealed draft at the end of step 1.
- **How it got here:** the first version of the same day had no accounts and let anyone download the files. The owner then asked for two sides with sign-in, few filters, a prompt per item and copy buttons that count, after 21st.dev. The first version is in this file's git history.
- **Known before step 1:** PIVOT has no place for an item's prompt, doesn't keep the mockup check's report with a saved design, and has no published kit to check against. The requirements say how each is handled (§8).
- **Only the first nine are candidates.** The other saved designs aren't the owner's alone to give away, so landing pages and components for the library will be new work.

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
5. The new versions replace the saved ones in My designs, only on the owner's yes. Both old kits are kept. Done on 2026-12-31.

## The site

It grows from `apps/site`: a short introduction with the install line, then the library. An item's page shows it running, on desktop and phone, with **Copy prompt** and no code. It gets a server, a database and sign-in, which today's static page doesn't have. Its look gets its own design round, in Titanium. The 3D story of today's page goes, unless that round brings a part of it back.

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
