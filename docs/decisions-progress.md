# Decisions — progress log

Tracks [decisions-plan.md](decisions-plan.md). Newest first.

## Where everything stands (2026-12-31)

For whoever goes on with this next, a new session included. What is below was true on 2026-12-31; the plans hold the detail.

- **Branches:** everything is merged into `dev`. `main`, npm (0.15.2) and the released plugin (0.26.0) are older. On `dev` and not released: preparing a design, the public library, one core for the consoles, Back that goes back, and the audit that counts hidden headings (pivot-studio 0.16.0, plugin 0.27.0, migration `0019`). A release waits for the owner to ask.
- **Next: the public library's step 5,** the owner's part: a domain, Cloudflare, two sign-in apps and the final texts ([guide](hosted-library-guide.md)), and their answers in the [review](hosted-library-review.md). What needs none of that is built.
- **The skills** ([pivot-skills-plan.md](pivot-skills-plan.md)): Phases 1 and 2 are done, and wave 1 of Phase 2b with them (`review`, `animate`, `polish`, `flow`, `console`), plus `design-system` and `audit`. Not started: wave 2 (`landing` with its styles, story scroll first), wave 3 (`shop`, `app`), Phase 3 (corrections become project rules), Phase 4 (references by part), and a shorter `pivot:design`, which is three words under its limit of 10,000.
- **To run it:** PIVOT with `npm start` on 4321 (the owner's real data: never test against it), a test PIVOT with `node scripts/start.mjs --scratch <folder>`, the library with `pnpm library:start` on 4600. To send designs, the PIVOT that sends needs `LIBRARY_URL` and `LIBRARY_UPLOAD_KEY` ([apps/library/README.md](../apps/library/README.md)). The owner's own PIVOT runs this `dev` since 2026-12-31. It isn't connected to the library yet: those two settings aren't in its `.env`.
- **On the owner's computer, not in this repository:** the designs themselves (My designs), their backups with the core's sources, demo and test scripts (`~/pivot-backups`), and the local library's data and keys (`~/.pivot-library-local`).
- **Small things found and not fixed:** the mockup check says "0 errors" for a page that is empty because its script didn't load; its touch-target rule doesn't see a hit area drawn with `::after`; a ticked core checkbox has no hover look; Stockroom's Overview has 150 words where 100 is the aim; the app's Order select is 36px high on phones; `preview.test.mjs` fails now and then around line 804; two messages in `packages/core/src/design.ts` still name `impeccable`; row 45 of the SPEC uses other projects' names as examples.
- **Open pull requests, older than this work:** 213, 87, 79 and 68. Nobody has decided on them.

## Public library, step 5: what needs no account of the owner's (2026-12-31)

- Status: Built on `feat/library-real-address`. Nothing is online and nothing was deployed. pivot-studio stays 0.16.0 (unreleased, covers the settings page). No migration.
- **Asked for:** "complete the host plan for pivot, log the requirement and question later for I review". The questions and the requirements it added are in [hosted-library-review.md](hosted-library-review.md).
- **Built:** closed unless opened, the nightly backup, Terms and Privacy pages, Settings › Public library, `pnpm library:deploy` with its settings file, and [the guide](hosted-library-guide.md).
- **Found and fixed on the way:** preparing a design again threw away what the owner had corrected on its card and in its prompt, and the final licence makes all eight be prepared again. Corrections are now kept; a corrected prompt is kept while the design's code is the same, and otherwise the report says that a new one was written.
- **Checked,** on copies in a test PIVOT and a closed library on this computer: the draft licence was saved in Settings, all eight designs were prepared again and sent, published with a (simulated) passkey, and copied as zips, each with that licence inside. A visitor and another account saw only "Not open yet". A night's backup filled an empty database with the same rows. The real address's configuration was packed by wrangler with made-up settings and not sent.
- **Speed:** the server guessed from the browser's name which picture to ask for early, and guessed wrong for a narrow window that isn't called a phone and for kits on a phone. The window's width decides now. A design's main picture on a slow phone: 3.2 s before in the audit, 2.2 s after; `pivot:audit` finds nothing on that page.
- **Not checked:** everything on a real address; Safari and Firefox; the free plan's computing limit.

## `pnpm library:start` installs what is missing (2026-12-31)

- Status: Built on `fix/library-start-installs`. No npm or plugin release, no migration.
- **Cause:** in a checkout whose packages were installed before `apps/library` existed, the build stopped with "vite ENOENT": the script never installed, and `npm start` only does when the app itself has no packages.
- **Now:** without its packages the script installs them first, as locked, for the library alone.
- **Checked:** with the library's `node_modules` moved away, the old script stops and the new one installs, builds and answers.
- No SPEC change.

## Public library, step 4: the site, on this computer (2026-12-31)

- Status: Built on `feat/library-site`, merged into `dev` (pull request 274). Nothing is online. pivot-studio stays 0.16.0 (unreleased, covers it), the plugin goes from the unreleased 0.26.1 to 0.27.0. No migration in PIVOT's database.
- **Built:** `apps/library` (the pages, the server, the `pivot-take` command, the address for Claude Code), PIVOT's **Prepare for the library** page with **Send draft**, and `library.md` for the design skills. SPEC §26 says what each does.
- **One interface:** the pages use the app's own components in place. What a visitor, a user and the owner see differs only by what the account may do, and the server checks it again.
- **Tried in a real browser** as a visitor, a user and the owner, at 1440, 834 and 390, light and dark, and by keyboard alone: look, filter, search, sign in from a copy, all four ways to copy, the command in an empty folder up to a passing build, publish with a passkey, a second version, withdraw and put back, numbers, users, block, log, delete an account, and Claude Code's sign-in with both tools.
- **Compared with the approved version:** the same movements with the same durations and curves, measured frame by frame.
- **Tests:** 28 in Cloudflare's own runtime for the server and the command, 4 for sending from PIVOT, one for the skills' wording.
- **`pivot:audit`:** nothing that stops anyone, on nine pages. Left: on a slow phone the main picture of a design shows after 3.0s (good is 2.5s).
- **A fresh reviewer** found eight things, all fixed. The three that mattered: "Block" was offered on the owner's own row, a design's list of pages held its search box and a person's name, and two connections looked the same.
- **Found by using it:** the site refused every real draft, because it trimmed the prompt before checking its seal; the tests had trimmed it too and hid this.
- **Differs from the approved version:** Connect shows the app's name but no matching code or computer name, which the sign-in standard doesn't pass on; after Connect the browser goes on to Claude Code's own page; "Copy command" on a component makes a folder of its own; Numbers counts weeks back from today; publishing with open errors asks for one tick more; a blocked account sees no "Write to us" yet. Three small dialogs are new: adding the passkey, opening the owner's side with it, and "ready to copy" when the browser wants a press.
- **Not checked:** Safari and Firefox, a real screen reader, Claude Code itself against the site (its protocol was used by script), and Cloudflare's own servers.

## The page audit counts headings only screen readers get (2026-12-31)

- Status: Built on `fix/audit-sr-only-headings`. Plugin: covered by the pending 0.26.1. No npm release, no migration.
- **Cause:** `page-audit.mjs` kept only the headings a sighted person sees, so a page whose `h1` is visually hidden (Tailwind's `sr-only`) was told it has none, and a hidden heading between two others looked like a skipped level.
- **Now:** for `no-h1` and `heading-skips` a heading counts when a screen reader gets it: clipped ones do; those not displayed, invisible, `inert`, inside `aria-hidden="true"` or empty don't. The other checks are unchanged.
- **Checked:** a page with clipped headings reported both before the fix and neither after; a page whose only `h1`s are kept from screen readers still reports `no-h1` (`page-audit.test.mjs`).
- No SPEC change: it doesn't describe the heading checks.

## One core for the consoles, all five steps (2026-12-31)

- Status: Done. The seven saved designs in My designs stand on one core, saved as **Console core**; titles, tags and notes stay, and so do both old kits.
- **Moved so far:** Support, Stockroom, Café chain, Vet clinic, both Nook projects and Clearwater CRM. A copy holds the core files its project uses and nothing else, and builds alone in an empty folder.
- **Lines of a copy, before and after, for the two Nooks:** 10,191 to 10,250 and 10,177 to 9,947. They stay about the same size, because the Nook kit was mostly the coworking business itself, which now sits in each project. Clearwater CRM: 8,155 to 8,454, of which 3,047 are the core.
- **Checked:** both Nooks used by script as a person would (149 checks each, on the copies), the mockup check with no errors, and seven pages of each beside the old ones. The four earlier projects: 68 pictures at 1440 and 390, none changed by what was added to the core; their own scripts pass.
- **Clearwater CRM checked:** used by script as a person would, as a manager, as a salesperson and on a phone (195 checks); the mockup check with no errors on the version made from its own copy; every page beside the old one at 1440 and 390, most also at 1180 and 834. Its chart, sidebar mark and dialogs were timed against the old version and move the same.
- **Found by using it, fixed in the core:** the account menu of a folded sidebar was cut off, in Support and Stockroom too; a field picked from a list kept its error after it was put right.
- **The six earlier projects after that:** 54 pictures at 1440 and 390 unchanged, and all their scripts pass.
- **Found on the way:** the mockup check says "0 errors" for a page whose script didn't load, as when a built page is opened without its assets. It should say the page is empty.
- **Step 5 needs a newer PIVOT:** the core has 99 files and a saved design held 80 at most. The limit is 200 now, and a design joins only the parts of its kit it uses (SPEC §25), so the core is stored once and a copy carries only what it draws with. In a test PIVOT all seven were replaced and built, and what PIVOT hands out is, file for file, the copy that was tested.
- **Found once the previews were built:** the core had class names Tailwind also has (`outline`, `table`, `grid`, `ring` and three more), so a project with Tailwind drew extra borders. They have other names now, and a script lists such clashes. The previews, which have Tailwind, match the plain builds on 94 pictures at 1440 and 390 but for a few pixels on five.
- **Backed up first:** the whole database, and the seven designs and both kits with every file.
- **Not checked:** motion against the old versions for the six earlier projects, and browsers other than Chromium.

## Public library, step 2: the first nine (2026-12-31)

- Status: Built on `feat/library-first-nine`, waiting for the owner. pivot-studio stays 0.16.0 and the plugin 0.26.1, both still unreleased. No migration. The nine were changed in copies; the owner's own designs are untouched until they say so.
- **All nine can be prepared** in a test PIVOT, none refused: a description, a name and mark in a file of their own, and a demo page for both kits. A kit's demo page, with its own theme and fonts, stays with the kit and out of the designs built with it (SPEC §25).
- **Names proposed** for the four that called themselves "PIVOT …": Parley, Stackwell, Oat & Ember and Fernhill.
- **Nook beside the picture it was drawn from:** "building by building" differs in colour and layout. "Next 30 days" is too close, so a second look was drawn for it. The owner decides.
- **One prompt tried three times (I4):** Clearwater CRM's, by three fresh agents: a bicycle workshop, a recruiting agency, a food bank. In all three the sample's own CSS files stayed byte for byte the same, 31 of 31 measured values were the sample's, and no page broke or ran over at 1440, 834 and 390. The part each had to invent (a photo strip, a board moved by mouse and keyboard, a week) was tried by hand and works. The other eight prompts are not tried yet.
- **The prompt says two things more plainly:** a component may be renamed, and no sample name stays. Written after the trials, so no agent has read it yet.
- **The trials found three faults in Clearwater CRM**, all made when it was rewritten in React: menus and lists opened in the window's corner, the account menu closed the drawer it was opened from, and "…" fell onto a line of its own on a tablet. Fixed in the copy.
- **The mockup check** has a rule for the first, `stray-menu`: it found the fault in the old CRM and nothing in seven sound designs.

## Back no longer goes round in a circle (2026-12-31)

- Status: Built on `fix/back-button-loop`. npm: covered by the pending 0.16.0.
- **Cause:** the full-screen view's Back was a link, so it added the item's page to the history, while the item's own Back went one step back, into the full screen again.
- **Now:** both go back in the history (`lib/step-back.ts`, from the browser's Navigation API): full screen to the item's page, the item's page to its list, past any items and full screens in between. Opened by a link, the full screen is replaced by the item's page.

## Public library, step 1: preparing a design (2026-12-30)

- Status: Built on `feat/library-prepare`. pivot-studio 0.16.0, no plugin release. Migration `0019`: one new table, `library_drafts`; nothing existing changes.
- **Approved by the owner on 2026-12-30:** the requirements; people sign in to copy, in the plugin too; the site and the samples inside Claude Code come together; more ways to take a sample than the prompt, as long as they are easy (command, a component's code, download). Written into the requirements (§6, §6b, §12).
- **What it does:** a saved design is packed as a project of its own with exact versions, installed, built without a network, opened in the closed frame the site will use, checked, pictured, described and sealed, in about a minute (SPEC §26).
- **Checked** on copies of two consoles in a test PIVOT: both come out sealed. One zip was unpacked in an empty folder: it installs, type-checks and builds, and all 34 files match the seal. Planted faults are each refused with the reason: a key, a local address, a font and a package that can't be passed on, a call to the network, a missing file, a third-party component (`library-drafts.test.ts`, `library-frame.test.ts`).
- **Found on the way:** neither kit has a page that shows it, so they can't be prepared yet, and neither console keeps its mark in a file of its own. Both are in "The first nine".
- **Left for later steps:** pages in PIVOT (step 3); each prompt tried by fresh agents (step 2).

## `pivot:audit`: what a picture can't show (2026-12-30)

- Status: Built on `feat/audit-skill`. Plugin 0.26.0, no npm release. No migration. No agent has used it in a real session yet.
- **Why:** the technical check at QA leaned on a third-party skill, so whoever hadn't installed it went without. Keyboard, screen readers and dark mode were covered in part, and speed not at all.
- **The skill** is the fifth one by job: look, report must and should, ask, fix, prove. Its script, `page-audit.mjs`, uses PIVOT's own Chromium behind the same gate as the mockup check, and adds no dependency. It gives no score and lists what it couldn't check.
- **At QA** it is the `qa` role on every surface, and nobody is asked for it. The slop check's critique uses PIVOT's craft rules; `impeccable` adds to both when it is installed.
- **Checked:** a test page for each fault, next to one with none (`page-audit.test.mjs`). A console broken on purpose in five ways: all five found. On seven built consoles from My designs: no must, two should, both real (a picker that hides its value from screen readers, rows that only a click opens).
- **Left:** two messages in `packages/core/src/design.ts` still name `impeccable`; they can change with the next npm release.
- SPEC #44, #53, #54, §10 and §23, README and the plan updated.

## One loading icon at every size (2026-12-30)

- Status: Built on `feat/loading-spin-up`. pivot-studio 0.15.2, no plugin release.
- **Asked for by the owner:** the icon in a button is the one they had chosen for a capture: the blades open, go once round the dot and lock into the logo. Small places had a light that went round standing blades instead; only reduced motion keeps that.
- **Checked** in the app's Add dialog (a line of text and the Save button) and the extension's settings, dark and light, and with reduced motion.
- SPEC #19 and DESIGN.md (M1) updated.

## Pictures no longer get stuck when a visitor leaves early (2026-12-30)

- Status: Built on `fix/stuck-pictures`. pivot-studio 0.15.1, no plugin release. No migration.
- **The fault,** with R2 on: when a visitor left before R2 answered, nobody read or closed that answer, and each one kept one of the client's 50 connections. With all of them taken, no picture loaded until PIVOT was restarted. It is older than Titanium.
- **The fix:** `GET /api/assets/[id]` passes the request's signal to the store, which stops asking or drops the answer. The data folder's store does the same with its open file.
- **Checked:** the new test in `r2.test.ts` times out on the old code. On the built app with a pretend bucket that answers after 400ms, 80 pictures left early: the next one never came before, and takes 0.4s now.
- SPEC #8 updated.

## Library cards: four to a row, silver in light (2026-12-30)

- Status: Built on `fix/library-four-columns`. pivot-studio 0.15.1, no plugin release.
- **Asked for by the owner** after a first look at the Titanium app on their own library:
  - five cards a row looked too small. The wall stops at four, where it had five from 1680px and six from 2160px.
  - in the light theme a card had the colour of the page: the white sheen lay over a nearly white face. Cards are now silver (`plate-silver`); the text on them keeps at least 5.4:1. The dark theme is unchanged.
- **Checked** at six widths from 390 to 2560px: at most four columns and no sideways scroll.
- SPEC §7 and DESIGN.md (The cards, Metal) updated.

## An overview is one page, not a stack of blocks (2026-12-30)

- Status: Built on `feat/dashboard-relates`. Plugin 0.25.0, no npm release.
- **Why:** the owner had approved a trial console's direction, then called its overview slop that needs no skill: a headline, three figures with bars and a chart of six months. It passed every rule (calm, 113 words, familiar forms, no open error), because the rules only asked for what must not be wrong.
- **Drawn again by hand on the same data,** and the owner likes it: layout, colour and motion. What changed: the chart sets this month beside the last one, day by day; the team is ranked beside it, and choosing someone turns the chart into theirs; the money still open is shown by when it is due; what waits for a decision takes one row. A first try ended on a strip of the days ahead that said "3 calls, 3 visits" in most cells: filler, replaced.
- **Built:** `craft/overview.md`: the questions first, blocks that answer each other, totals that open up, one block that leads, small finishing touches, and four tests before it is shown. It says it is not one layout, because rules drawn from one picture have led every console to the same page before. The console, review and redesign skills and the reviewer read it.
- **Not measured:** the check can't tell whether blocks relate; the reviewer looks for it in the file.
- **Trial, another trade and a reference** (coworking spaces, two versions): the reference's look was kept without copying it, its four figures over a table were left out, blocks answered each other, every rule tried held. The owner: the design system and the rest are fine; **the charts are not**, too hard to understand and not beautiful; only lines, columns and pies.
- **Why the charts went wrong:** `overview.md` itself asked for them: "drawn in pieces, one for each quote", "no two blocks look alike". Both are gone.
- **Three charts, ready made:** `scripts/chart.mjs` and `craft/charts.css` draw a line, columns, bars and a pie as markup that needs no script, shows its values under the pointer and holds a table for screen readers; `craft/charts.md` says which question takes which. `odd-chart` and `tiny-chart` are new in the check: over 33 older mockups they stay quiet on 21, and the others hold rows of pieces, several of which the owner had turned down.
- **The look follows the design** (the owner, the same day: good, but rather plain; keep the kinds, restyle them for each design): corners, weight, area, grid, track and colours are values of the stylesheet, with three looks to start from beside the plain one.
- **Words:** both versions stood at 180 and 194 with only a warning. The error starts at 160 now; the approved consoles measured hold up to 150.
- **Time:** 37 minutes for two versions, 18 of them waiting: five whole walks, for a round that only picks a look. The console skill asked for interactive versions with every role, which overruled "a static file of two pages"; the look round is static again, and says so in both places.
- **The same agent again, with the chart rules:** both versions redrawn in about 13 minutes with one whole walk. Only lines, columns and pies, in the soft look the reference asked for without being told; 153 and 154 words. The owner: both good.
- **Consistency from a reference of one page** (the owner's question): six more areas and a second role in each of the two versions, 45 minutes. Every page has its title at the same size and place, the same cards and the same primary action, and what the reference doesn't show (a rooms board, floor plans, contracts in columns, forms, settings) follows from its parts. A change on one page reaches the others, and the sums agree. The owner: well done, both.
- **Still weak there:** four pages of one version repeat the reference's four figures over a table; short bookings hid their time, and taken rooms hardly stood out from the page (both fixed by hand). Two consoles from one reference look alike until one gets its own colours, which the owner asked for.
- Not tried: a look round drawn as static files.
- SPEC #53 updated. No migration.

## The app in Titanium (2026-12-29)

- Status: Built on `feat/titanium-app`. npm 0.15.0, no plugin release.
- **Asked for by the owner:** the new logo and palette from their Titanium kit, and the app redesigned to fit. Black and silver only; the app first, the landing page later.
- **Chosen over seven rounds** (design session `1b793901`): five layouts, then two drawn from how 21st.dev lays out its own pages. The owner approved "Two modes" in PIVOT, with three equal cards per row and their names.
- **Built:** tokens for dark and light, the new mark and icons, a header with Library and Sessions, the Tags panel in place of the filter column, picture cards without a tile, the item page with its picture at three quarters, a session's versions side by side, settings with a contents list, and the extension in the same colours. The glass, the folder shelf, the filter column and the breadcrumbs are gone.
- **After the owner tried it:** the header is one step lighter than the page with a soft shadow, and changing between light and dark spreads from the switch and closes back into it.
- **Metal** (2026-12-30, asked for by the owner): buttons, chips, panels, the header, the page and the picture frames have a metal finish, and a light follows the cursor over them. The light/dark switch is a key after "Dark Mode Toggle" by Voicu Apostol: up with light leaking from under it, or sunk with its moon lit. The first reflection split a button in two; it now runs round the face as in the reference. Checked in both modes: 60 frames a second while the mouse moves, nothing runs at rest, 4.5:1 with the light at its brightest, still for touch and reduced motion. The owner then compared six button finishes on the running app and picked **Backlit**: a plainer face with light leaking from behind it. Out of six headers they picked **Islands**: the wordmark with the modes, search, and the actions float as three parts, with no bar behind them. Checked at nine widths from 320 to 1920px. Last, the Library's pictures were too large to scan, so the card from before Titanium is back as a metal tile, and a wide window gets more columns instead of larger pictures (eight whole cards at 1440 × 900). They compared it with five other cards and kept it. The light under the cursor went from 560 to 240px in radius. The loading icon is now the mark everywhere: its blades open, go once round and lock while a page is captured, and in small places light goes round them; it replaces the plain spinning arc in the app and the extension.
- **Server:** `GET /api/counts` has `sessions`; the session list has `latest` and `waiting`; a listed resource has `collectionIds`. No route, field or address was removed. No migration.
- **Checked** in the running app at 1440, 834 and 390, dark and light: before and after compared page by page, 25 interactions, contrast, headings and sideways scroll at 320. An independent review found eight things; six are fixed.
- **Left as they were:** the library still opens on Recently edited (the mockup said Newest first), and Desktop in full screen is still the window's own width, so on a phone it shows the phone layout.
- SPEC #19, #31, #33, #51, §7, §7a, §8, §9 and §15 updated; DESIGN.md rewritten. The landing page still wears Slate & Mint.

## A saved design's cover follows its new code (2026-12-30)

- Status: Built on `fix/design-cover-after-replace`. npm: publishes 0.14.2 (fixes the cover). Plugin 0.24.2.
- **Why:** `save_my_design` with `replaceCode` and new screenshots kept the first screenshot ever saved as the cover, and `which: "shots"` returned pictures of code that was gone.
- **Built:** replacing the code marks the screenshots it had (`earlierShots`), and the next desktop screenshot takes the cover when the cover was PIVOT's own choice (`autoCover`, or its screenshot of a preview build). A cover the owner picked stays. SPEC §22, "Screenshots of replaced code".
- **Earlier screenshots are kept, not deleted:** under **Earlier** on the design's page and in the zip's `earlier/` folder. Share, Export, `get_my_design` and `which: "shots"` leave them out while there are newer ones, and the MCP tools say so. They no longer count towards the 12 a design holds, which would have refused new ones after a few replacements.
- **No migration:** both are optional fields inside `meta.myDesign`. A design replaced before this fix keeps its old cover until its code is replaced again.
- **Not covered:** videos of replaced code are still shown with the current ones, and code replaced without new screenshots keeps the old cover even after its preview is built again.

## No line down one side, whatever its colour (2026-12-29)

- Status: Built on `fix/side-line-any-colour`. Plugin 0.24.1, no npm release.
- **Why:** the owner had asked for no lines down the left of selected items, and found a white 2px one on the selected collection in a mockup. `core.md` and `side-stripe` only spoke of coloured stripes, so a white one passed.
- **Built:** `side-stripe` compares a selected item with the ones beside it that aren't: a line only the selected one has is an error in any colour, drawn as a border, a shadow, a `::before`, an element of its own or a mark that slides. On cards, rows, menu items and alerts a neutral line counts from 2px when it stands out from its ground. Dividers, cell borders, quotes, timelines, carets and resize handles pass.
- **A second hole:** in an interactive version, a press that changed only a shadow or a `::before` looked like no change, so that state was never measured and the button was reported as dead. The walk now reads how chosen items are marked. Because of that, a walk saved by an earlier version is done once more on pages with a chosen item.
- `core.md`, `app.md` and the reviewer say any colour. The console skill reads those two and needed no change.
- **Tried on 683 pages of 243 older mockups:** every earlier finding is kept; new are one neutral line on a selected settings item, one grey bar on a row, and two coloured ones whose colour format the old rule couldn't read. No false alarm was found among them.
- SPEC #52 updated. No migration.

## A dashboard is understood at first sight (2026-12-29)

- Status: Built on `feat/dashboards-at-a-glance`. Plugin 0.24.0, no npm release.
- **The owner's words** on four trial consoles: the dashboards hold far too much text; people should understand them at a skim, and detail belongs on a page of its own.
- **Measured:** those four opened on 211 to 269 words. The owner's earlier dashboard that nobody complained about has 79. Most older trial consoles open on 160 to 400, so this was the skill's fault, not one agent's.
- **Built:** the rule in `craft/app.md`, the map in `pivot:console` (a console opens on an overview; the pages people work in stand behind it), a five-second test for the reviewer, as someone who started today, and `wordy-dashboard` in the check.
- **Tried by hand** on one of the four, in three steps, each judged by the owner. 28 words, the old picture drawn larger: ugly. Three versions of 41 to 47 words with rings, hatched units and a curve: few words, but too hard to understand. So a word limit alone was the wrong rule. The fourth has 138: a plain title to each block, numbers with their units, bars with the numbers on, and the two decisions by name.
- **The rule after that:** understood at first sight by someone new, familiar pictures, no meaning in colour alone, about 100 words.
- **One look for everything** (the owner, on those versions): all four stood on the same frame, a grid of rounded cards. Compared with eight screens side by side, seven were that grid, two of them made by agents with the skill. The likely causes: the versions differed in colour and picture, never in frame; the house styles had been turned into parts only; and "one question to a block" reads as one card each. Now each version of a look round stands on another frame, at most one of them a card grid, and the reviewer looks for it. Three more versions of the same content were drawn by hand to show it: one open sheet, a ruled page, one reading column.
- **Off course, and rewritten** (the owner, on a trial with a fresh agent: a made-up service company's CRM, three versions with yellow cards, a green shell and a blue picture that filled the page): far too colourful; a console doesn't need it. Traced to the rules written after the first blind test, where one remark on one pair became "colour is present", "a whole strong field", "another colour in each version" and pictures drawn from the trade, while the styles the owner had approved were turned into parts only.
- **Now:** `craft/look.md` and `craft/house.md` are rewritten. The look is settled and calm: neutral grounds, a black primary action, one mark in the accent, small state badges. The versions of a look round differ in layout, on four frames (set-in sheet, open sheet, ruled page, dark sidebar). Big figures and Warm are only for users who ask. `craft/app.md` asks for the most familiar form and forbids invented pictures.
- **Tried again** on the same request with another fresh agent: 0.4 to 0.7% of the screen in colour (22 to 60% before), three layouts, about 14 minutes. The owner: this is their taste, and they picked the open sheet that leads with what to do. What still bothered them was the typeface: the agent had swapped Geist for a face "drawn for" the language. The type is now part of the look in every language.
- **The whole console** followed from the picked layout, with the look's own typeface: eight areas and a second role, 0 to 0.7% in colour, no open error, 35 minutes. Used by hand: a call, a quote, a customer and a visit each show up on the other pages, and the call-back dates are right. Still weak: two pages leave much of the window empty, and a choice made in advance in one form is easy to save by mistake.
- **Measured by the check** (`colourful`): over 5% of an app screen painted in a colour is a warning, over 10% an error. On 17 screens the owner has judged: none of the neutral ones is flagged, every rejected one is, and so are the two in the Warm style. `only-rows`, which asked for something drawn, is gone.
- SPEC #52 updated. No migration.

## The check looks at a tablet held sideways, and a late fix costs less (2026-12-29)

- Status: Built on `fix/check-tablet-and-rounds`. Plugin 0.23.1, no npm release.
- **Trial of 0.23.0** on a made-up print shop (empty library, the trade only, one round of four notes): the feedback round took 13.7 minutes, against 49 for the trial before it; the whole trial 68 minutes in three rounds. One run each, on different briefs.
- **What it showed:** the board's title broke onto three lines at 1024px, which the check never opened; the agent walked everything three times in the round, once before the reviewer's findings were in; and a button that empties the form was reported as an error.
- **Built:** 1024 × 768 as a sixth width; `title-squeezed` and `name-breaks`; `--interactive` presses only what a change of the stylesheet reaches; `feedback.md` puts the walk after the reviewer; "clear the form" is recognised by its name in more languages and by what it empties.
- **Measured** on that console: a late fix in the stylesheet 24 s instead of 66. The new width also found a real fault that both the agent and the trial's judge had missed (a page that scrolls sideways at 1024). Tried on 54 older mockups.
- SPEC #52 updated. No migration.

## Feedback rounds check only what changed (2026-12-29)

- Status: Built on `feat/faster-rounds`. Plugin 0.23.0, no npm release.
- **Asked for by the owner** after a trial console took its agent about two and a half hours, 49 minutes of them for one round with four notes.
- **Where the time went,** from the trial's transcript: about 40 minutes writing, 54 waiting for scripts. In the last round the whole walk ran four times, because any edit made the report worthless; the walk also went through the whole product again from every page; and the agent wrote 14 browser scripts of its own.
- **Built:** `--page` and `--since`, walks kept per page, shared navigation pressed once, widths side by side, one picture per width, and `mockup-try.mjs` for the task scripts. `feedback.md` says what a round's check is, that the reviewer sees the changed pages only, and that nothing unasked is added.
- **Measured** on that console (8 pages): quick check 14.6 s → 6 s; a change on one page 29 s instead of about 3 minutes; the whole walk leaves 23 controls untried instead of 581 in the same 3 minutes; five task scripts 3 s. The same rules were found.
- Two finish rules from the same trial, in `craft/app.md`: the last button of a form stays in sight, and a toast never covers a control.
- **Not proven yet:** how long a whole round takes now. No agent has worked with these rules.
- SPEC #52 updated. No migration.

## A new user's first hour, from npm and the marketplace (2026-12-27)

- Status: Built on `fix/new-user-instructions`.
- **Why:** the skills are for the community, so they have to work on a machine that isn't the author's. Everything before this was tried where a checkout, a library and other skills already existed.
- **Tried:** `pivot-studio` 0.12.3 and plugin 0.16.0, installed as the README says, in an empty home folder with an empty library: `start`, `doctor`, `passphrase`, `extension`, saving a page, the agent's search and pictures, a brief, the mockup check's refusals, a round, the watcher, feedback from the page.
- **Fault:** the app told people who run `npx pivot-studio` to use a checkout's commands. The worst was in the approval dialog, `pnpm owner:passphrase`: without it nobody can approve in PIVOT. Settings, the skill dialog, capture errors and the extension had others.
- **Fix:** `packages/core/src/install-commands.ts` gives the commands of the install PIVOT runs from, with `--data-dir` when the folder isn't the default. The plugin's and marketplace's descriptions name every skill.
- Not covered: a whole design session run by Claude in that empty home, and Linux or Windows by hand (GitHub runs the tests on Linux).
- `pivot-studio` 0.14.1, plugin 0.22.1 (brought up to date with `dev` on 2026-12-29). SPEC §20 updated. No migration.

## A saved design is a project that runs, and shared parts are stored once (2026-12-29)

- Status: Built on `feat/standalone-designs`. pivot-studio 0.14.0, plugin 0.22.0.
- **The owner's question:** are the saved designs built on their own, and is what someone copies enough to build? Mostly not. Of twelve, one built as it was copied; four consoles opened as finished pages but had no code that builds; the others asked for files of the project they came from, and nothing said so.
- **Approved:** each design taken along is a small project that runs after `npm install`; PIVOT tries that build when a design is saved and names what is missing; the sample consoles become React with plain CSS, one project each without a bar to switch between them; what they share is stored once and goes along in every copy.
- **Built:** `standalone.ts` (what is missing, and the project around a design), `add --project`, the project files in the zip, the page's **Alone**, **Built with** and **Used by**, and the `kit` kind. The four designs taken out of other projects stay as they are and say what they need.
- **The mockup check** took the highlighted bar of a chart for a box out of line: a bar in another colour on the same line is a bar now.
- SPEC §22 and §25, DESIGN.md and `build.md` updated. No migration.
- **The full-height rule, changed with the owner's yes.** They asked whether it made sense after seeing the consoles again. It was right for a calendar and a map, and wrong as a gate: to pass it, hourly bars nobody understood went into cards, and sliders were pulled apart. Now the frame runs to the foot of the window and the content ends where it ends; height goes to what reads better taller; nothing is added to fill a hole; every chart answers a question and shows its values; `short-page` only mentions it. SPEC #52, `craft/app.md` and the reviewer updated.

## Taking a design along: copy, look, add (2026-12-28)

- Status: Built on `feat/copy-options-and-full-view`: steps 1 and 2 of the proposal the owner approved. pivot-studio 0.13.0, plugin 0.21.0.
- **The owner's request:** designs written so that people on any stack can use them; the copy options 21st offers, for a design as well as a component; full pages that are responsive, with a full-screen, interactive view.
- **Format:** React with plain CSS, and the look in custom properties. CSS goes into any project as it is; Tailwind classes only into one that has Tailwind. PIVOT makes the Tailwind names from the tokens, so nothing is lost for those who use it.
- **Built:** the Copy code menu, `GET /api/add` and `pivot-studio add`, three widths and Full screen, the preview's tools moved off the preview, and `checkedPage` on `save_my_design`.
- **Tried** on a scratch PIVOT with a console, a 21st component and a small piece, with a mouse, the keyboard and a phone's screen: every copy read back from the clipboard, the command run in an empty project. An iframe of the design used to have PIVOT's buttons over its own top-right corner.
- **Not done yet** (step 3, waits for the owner): the four sample consoles are still HTML and JavaScript, and one of them leaves the foot of its first page empty.
- SPEC §25 is new; §8, §20, §21, §22 and DESIGN.md updated. No migration.

## A page of fixed pieces fills the window (2026-12-28)

- Status: Built on `feat/fixed-pages-fill-the-window`. Plugin 0.20.1.
- **The owner's rule:** a page whose layout is fixed, such as a dashboard that shows set figures and doesn't grow with its data, shares out the full height. They had said it once of a sample dashboard; the skill then got one sentence, for dashboards only, that nothing measured, and the next trials left the foot of the window empty again.
- **Now:** `craft/app.md` says it for every page of fixed pieces, the reviewer looks for it, and the check measures it: `short-page` (an error when more than 12% of the window stands empty under the last piece; a warning when a list ends the page) and `hollow-card` (a card more than 40% empty at its foot, so that stretching isn't the way out).
- Tried on 90 past mockups at 1800x1000 and 1440x900: nine of them end early, among them two pages of a console from the last trials and one of our own samples; the dashboard the owner had us correct passes, also at 1920x1300.
- npm: no release. SPEC #52 updated.

## Four trials on real projects (2026-12-28)

- Status: Built on `fix/skill-after-real-projects`. Plugin 0.20.0.
- **The trials:** copies of three real projects, with and without references, with and without a design system. A person answered as an ordinary user who doesn't know code, gave one round of feedback, and approved nothing. Criteria and the user's answers were written before the runs.
- **What held:** the right skill was picked from plain words in all four; each run read the project's rules and kept those that were tried; the look came from the trade when there was no reference; an existing design system won over a reference in other colours, and the agent said why. Finish faults found by hand: 2, 2, 1 and 0. Each case ran once, and the person who played the user also judged.
- **Questions:** five to eight at the start, always one about `pivot:console`, once one about CSS or GSAP. Now at most four, once, in the user's words; the rest is decided and said in one line.
- **What the check missed:** the mark behind a tab standing 288px from the chosen one (`marker-off`), and words on the edge of a schedule's block (`tight-text`). The first was on a page the check never really opened: it set the page bar's radio without pressing it, so a page drawn by a script stayed on the page before. It is pressed now.
- **The mockup's own bar** pushed side menus 36px down, so their foot was cut in two of the four (`foot-cut`). The bar has one height, `--pv-bar`, and the skill says to leave it room.
- **Time:** 60 and 68 minutes for the two consoles of four pages, the wait for answers included. Much of it went into walking the whole console again after each small fix, up to three minutes a time. `--quick` measures the same three consoles in 6 to 11 seconds; the whole walk is for before the reviewer and for the end.
- Tried on 70 past mockups: the three rules speak on 15 of them; the ones looked at are real, a few of them slight.
- Not tried yet: a new design session with these rules. npm: no release. SPEC #28, #44, #52 and §23 updated.

## Fix: the WebRTC test that failed on a busy machine, and a reset that could end a script (2026-12-27)

- Status: Done on `fix/webrtc-backstop-flake`.
- **The failure:** the init script that removes the WebRTC constructors, measured alone on full Chromium, let packets out of a sandboxed frame inside a sandboxed `srcdoc` frame. Reproduced under load: 11 of 28 rounds at load 17 to 19. Nothing got past the switches, or both guards together (what `runPlan` uses): 0 packets from any vector at load 25, including rounds where the init script had missed the frame.
- **Why:** it is a race the script can't win. Full Chromium runs a sandboxed frame in its own process, and attaches a `srcdoc` one without pausing it (`waitingForDebugger: false` in the protocol log), though Playwright asks for every frame to be paused. Its content, and any frame inside it, may run before the script arrives. A frame with a URL is paused: nested in one of those, the script held in 28 of 28 rounds.
- **Not made reliable, on purpose.** Turning off the separate process (`IsolateSandboxedIframes`) works (24 of 24), but the preview window shares these launch options, and a mockup would then run in the same process as the window's controls. A CSP `webrtc 'block'` has no effect in either binary.
- **What the test asserts now:** on full Chromium, the init script alone is no longer held to zero on that one vector (the plain `srcdoc` frame was already excepted). A new vector, a sandboxed frame inside one with a URL, keeps it tested on nested frames. The switches alone and both guards together are still held to zero on every vector, and the headless shell on all of them.
- **The unhandled `read ECONNRESET`** was a bug in the gate, not in the test: a `CONNECT` socket had no error listener while the gate decided, nor after a refusal. Full Chromium's own background requests are refused there, and when the browser closes while the machine is slow, the refusal is written to a closed connection and comes back as a reset. It would have ended `motion-qa`, `mockup-check` or `preview`. With the event loop stalled on purpose, closing real browsers raised it 4 times in 44 launches before the fix and never in 51 after. A client that leaves while the gate decides, by a reset or a plain close, is now connected nowhere. A new test covers 24 ways to leave, without a browser.
- **Three sessions had fixed parts of this side by side.** This branch holds the best of each: the 24 cases from `fix/qa-gate-socket-error`, and from `fix/webrtc-guard-test` five more measurements of both guards on the two frames where only the switches hold.
- Files changed: `plugin/skills/design/scripts/motion-qa.mjs`, `motion.md`, `motion-qa.test.mjs`, SPEC (motion QA). Plugin 0.19.2; npm: `pivot-studio` 0.12.4, since the package includes `motion-qa.mjs`.
- Checks run and results: the WebRTC test passes on both binaries in 3 of 3 runs at load 20 to 25, where it failed in 2 of 3 before. `pnpm check` and `pnpm plugin:validate` pass.

## The mockup check reaches the whole console (2026-12-28)

- Status: Built on `fix/check-walk-speed`. Plugin 0.19.1.
- **The complaint,** from the agents of the last trials: a console of four screens wasn't walked through in three minutes, and a ticking clock made every screen look new.
- **Now:** up to four pages walk side by side, sharing one list; a screen with no new control in it isn't visited again; the kinds pressed least go first; what changes while nobody touches the page is left out of the comparison.
- **Measured on six consoles:** in one minute 168 to 278 presses instead of 94 to 107 on the four that were run both ways, with every kind of fault the old walk found still found. Five of the six leave nothing new untried in about a minute (on two of them 31 and 116 more of kinds that had opened nothing new were left), the largest in two (460 presses; before, three minutes left 90 controls untried).
- **False alarms fixed:** the bars of a chart as `mixed-height` or `off-line`; a control the page had put the focus in as `no-focus`; a skip link above a scrolled page; a chosen marker on a map; a busy button that does nothing; `only-rows` said of any list, now only of the first screen.
- npm: no release. SPEC #52 updated.

## Blind, without the skill was better (2026-12-28)

- Status: Rules rewritten on `fix/skill-after-swim-trial` (plugin 0.19.0). The second blind round is judged: the skill's version won both pairs.
- **The test:** two fresh agents, the same page of text from a lift-maintenance firm, one with the skill and one with nothing. The files were shuffled and stripped of what gives a side away. An agent that didn't know the sides judged them against twelve criteria written before the runs, and the owner chose without knowing either.
- **The result:** the owner chose the one **without** the skill, for looks and for daily use: more colour, more kinds of component; the other was all data and might bewilder. The judge chose the same, about 75% sure. On the criteria the skill's version was slightly ahead (10 met against 9). It took 35 minutes against 28.
- **Why, measured:** both first screens hold the same number of words (409 and 413). In the skill's version 0.8% of the pixels had colour, against 10.4%, and about 70% of the words sat in rows with nothing drawn. Its three looks were one arrangement in three dressings.
- **The rules asked for exactly that:** "the same content in every version", "each version is another of the house styles", "little colour, on purpose", a long section on tables and none on anything else.
- **Now:** `craft/look.md` starts from the trade (what leads, the questions people ask, what the trade already looks at, where the colour comes from) and the house styles come after, as parts to build with; versions differ in idea, lead, main picture and arrangement. `craft/app.md` has "Show it as what it is": for each question, the form that answers it, a table being one of nine. The check says when a first screen is only words in rows (`only-rows`, a warning): it speaks on all three looks of that trial and on neither the version the owner chose nor the swim school's.
- **Shorter:** build and QA moved out of the main file into `plugin/skills/design/build.md`, read after the approval. What every session reads went from about 12,000 words to 9,800.
- **From here on,** a change to the design rules is judged blind against no skill, not by whether its result passes our own check.
- **The second round, with the new rules:** two pairs, the same lift firm again and a regional blood bank the rules had never seen. The owner chose the skill's version in both, without knowing the sides: easier on the eye on every page of the blood bank; type, colour and tables on the lifts.
- **What that doesn't prove:** two pairs, one judge. All four agents could see the owner's comments on the first round, so the side without the skill knew their taste too; a clean run needs a session of its own. Nobody checked the second round against the criteria. The skill's runs took about 40 and 43 minutes against 26 and 25, partly for the look round.
- **Still open, from the agents' reports:** the check's walk doesn't finish a console of four screens in three minutes, a ticking clock makes every screen look new to it, and it calls data bars `mixed-height`.
- **Not fair in that round:** the prompt for the side without the skill said the result would be judged on its looks; the other prompt didn't. In the second round both say it.
- npm: no release. SPEC #52, #53 and #54 updated.

## A console from business rules alone, and four corrections (2026-12-28)

- Status: Built on `fix/skill-after-swim-trial`. Plugin 0.19.0.
- **Trial:** can the released skill (0.18.0) make a good console when there is nothing but the business? A swim school, one page of text: who works there, limits, waiting list, payments. No references, no brand, no sample console to look at. 24 minutes, about 365,000 tokens, nothing touched by hand before judging.
- **Held:** three clearly different looks, a detail of the trade's own (places in a group drawn as floats on a lane rope), and every rule that was tried by clicking: group limits, the 24-hour offer, one catch-up in the same level, certificates, no check-in while unpaid, no income at the desk.
- **Failed:** four things the client's text implies have no control (reporting sickness, moving a lesson, moving up a level, the owner's view); a rule with two readings was settled without asking; all three looks shared one typeface.
- **Typefaces:** the skill forbade Geist as a default while `house.css` defaulted to it, and no font came with it. Each style now brings its own open face, and `scripts/house-style.mjs` writes a style as one sheet with the face inside, Vietnamese included. They are under the SIL Open Font License, kept beside them.
- **Hover:** a primary button in a brand colour was mixed with the page's cream under the pointer, and its text fell from 4.96:1 to 3.97:1 in Warm. It now goes toward the ink (`--solid-over`). The check reads contrast under the pointer too (`hover-contrast`), and a test holds every style to it.
- **Every line of the request lands somewhere:** the brief lists its tasks, rules and roles with the control that does each, or says it is left out; the reviewer starts there.
- **The walk said nothing when it ran out of time.** On this console it pressed 105 controls and never reached 78. It now says `NOT FINISHED` with their names, takes `--minutes`, and the save repeats it.
- npm: no release. SPEC #52 and #53 updated.

## A house style for app screens (2026-12-28)

- Status: Built on `feat/house-style`. Plugin 0.18.0.
- **The same console again, with 0.17.0:** the look round ran as written: three clearly different looks on one screen, each with a sheet of the parts, four references from the library and none from the web, eight findings by the reviewer, all fixed. The round took about 18 minutes of work and 94,000 output tokens. The full screens, folding and calendar were not drawn yet, so those rules are still unproven.
- **The owner's verdict:** good and consistent, but each look is a different taste. They asked for a skill that designs the way they like, and sent eight dashboards and sidebars. This replaces the earlier answer (2026-12-27) that the skills shouldn't follow the owner's taste.
- **What the eight have in common:** hardly any colour, three grounds, large light figures with a small change chip, pills for what is pressed, one card or chart that leads, hatched bars with one solid, an icon rail or a quiet sidebar with a raised current item, light and dark as equals.
- **Then they picked, from 22 more:** the motion of nine live components, the look and layout of two app screens, the layout of a third. That changed the first draft: smaller type and radii, hairlines on cards, a black sidebar as a second face, a list as one card with its filters in the head, settings as cards with their own Save. The turned-over lead card and the hatched bars are gone.
- **Motion, measured on the nine:** they set off within a frame or two, cover half the way in 20 to 110 ms and land softly after 130 to 330 ms, some with a slight give. `house.css` has these times (140, 260, 380 ms) and curves; `craft/motion.md` now lets a filter's rows close up and a chart bend to a new period.
- **Now:** `craft/house.md` says it and `craft/house.css` holds it, written for PIVOT and copied from none of them. An interactive sample console (overview, list, settings, dialog, in three faces) passes the mockup check. A test keeps both themes on the same roles and every text at 4.5:1.
- **The owner on the interactive sample:** beautiful. One change: a focused field had a blue border whatever the primary colour was. Focus now takes the primary action's colour, in `house.css` and as a rule in `craft/core.md`. Looking at it also showed a second line inside the field: `double-focus` only knew inputs that draw their own border, and now also reads a bare input inside a bordered box.
- **A bigger hole behind it:** the check measured a new screen 80 ms after the press. A page that fades out before the next comes in was measured empty, and the page after it was taken for one already seen, so on such a console only the first page was really checked. It now waits until the screen stands still (half a second at most), reads fields on every screen it opens, and clears its marks from pages that have gone. On the sample it went from 18 presses to 27.
- **A false alarm fixed on the way:** `mockup-check.mjs` read hover before it had arrived on pages whose reduced-motion rule keeps colours easing with `!important`, which is what `motion.md` asks for, and reported `no-hover`. Its own freeze now wins.
- **Four styles, not one (the owner, the same day):** they like too many different things for one style. `craft/house.md` now holds Quiet, Big figures (the first draft, from the eight dashboards) and Ruled (from the three sidebars among them). Both kept. Then Warm, for shops and counters: it opens with three jobs and the people waiting, not with figures. One set of parts and one motion, dressed four ways. The sample exists in all four, light and dark, with a page of parts: drop-down, calendar, drawer, dialog, toast. It stays with the owner, not in this repo: MIT would let anyone resell it.
- **Four sample projects, one per style** (the owner's, kept out of the repository): customer support, a café chain, a stockroom and a clinic. Nine kinds of page each, from an inbox and a drag-and-drop board to a rota, a what-if, a bay map, an order in steps, a day calendar and a bill. All four are drawn from one kit of parts.
- **What the owner asked for while they were made:** the client's logo at the head of every navigation, and pages under a place in every style, not only Ruled. The place keeps its pages under it in a sidebar and shows them as a menu beside a rail, a bar or a folded sidebar. Both are rules in `craft/house.md`; `house.css` has the parts (`.nest`).
- **What only use found:** walking every flow with real clicks and keys showed four faults no picture or measurement had: a search that lost the caret after one letter, text areas that couldn't be pressed, a dialog under the drawer that opened it, and a folded sidebar scrolled past its own icons.
- **The owner on the four projects,** four faults: a table too close to its card's edge, a dashboard that left the rest of a tall window empty, a half-ticked box whose dash sat at its edge, and a page of bills with nothing in its right third. A fifth stood in their picture: titles 18px off their figures, pushed by a hidden sort arrow. `craft/app.md` now has a line for the table's edge and titles, and one for filling the window. The check has `title-off-column` (an error) and `tight-table` (a warning); both speak on the version the owner saw. On 98 past mockups they spoke in two and three.
- A false `flash` fixed: another page that names some of the same things is a new page, not a list drawn again.
- Three more false alarms fixed: a drawn drop-down named by its label (`name-differs`), the arrows of an open calendar (`no-date-picker`), and text on a marker drawn by `::before`, which was measured against the bar under it (`contrast`, `invisible-text`).
- It is a default, not a rule: the user's words, DESIGN.md and the brand win.
- Not proven yet: no agent has designed with it.
- npm: no release. SPEC #54 updated.

## The look first, and a shell worth using every day (2026-12-27)

- Status: Built on `feat/console-look-and-shell`. Plugin 0.17.0.
- **Trial:** a console from an empty project, with the released plugin (0.16.0) and the owner's real PIVOT, from one plain sentence that named no skill. It chose `pivot:console` by itself, asked six questions in two dialogs, proposed nine references, wrote screen contracts, passed its own check, sent the reviewer and saved two directions: 39 minutes, about 165,000 output tokens.
- **The owner's verdict:** motion and functions fine, the first direction clearer. Five faults: table columns too wide or too tight, no step for the design system and a look that isn't beautiful, a sidebar and top bar without care (no folding, little motion), no date picker.
- **Why they got through:** the rules said "set widths" and nothing about the spare room; told the agent to propose "one calm direction", so the look was a text draft that came last; said where navigation goes and nothing about its quality; and never mentioned dates.
- **Now:** `craft/look.md`, a look round before the screens; rules for folding, column widths and dates in `craft/app.md`; the reviewer asks about each. Three measurements: `uneven-columns` and `no-date-picker` are errors, `sidebar-fixed` a warning: it also spoke in 16 past sessions, and a redesign inside an existing shell rarely gets to change it. On 133 past mockups `uneven-columns` spoke in three sessions.
- **References, the owner's rule:** the trial proposed three marketing pages among five layouts for a console, and found them on the web, since real app screens sit behind a login. The skills now search only the library, keep only the right kind of screen, propose at most six and say when there is none. `propose_references` refuses a marketing page for an app screen unless the user named it. The Reference sources question is gone. The catalogs, the 21st.dev hook and `search_external` still work; the skills no longer start them.
- Not proven yet: no agent has run the look round, or a design with no references.
- npm: no release. SPEC #54 updated.

## Component previews sit in the middle of the view (2026-12-27)

- Status: Built on `fix/component-preview-centred`.
- **Fault:** only a component saved without a demo was centred. A demo that renders a narrow component and nothing around it stood in the top left corner, while 21st's own picture of it is centred.
- **Fix:** `packages/core/src/preview-centre.ts` puts a component's content in the middle, both ways. Builds include it, so covers, recordings and the fidelity check's picture are centred; the preview server adds it to previews built before, so none needs a rebuild to be shown centred. Full-width sections and page layouts keep their size, and anything bigger than the view starts at its top left. Saved designs are left alone.
- Tests: `preview-centre.test.ts` measures it in Chromium (narrow, wrapped, full-width, page-like and oversized demos). The six previews in the owner's library were measured read-only at 1180 and 375px.
- Cloud builds need `builder setup` run again for their pictures to be centred (`builder/build.mjs` changed). `pivot-studio` 0.12.3; SPEC §21 and DESIGN.md updated.

## Tests run on GitHub, not on push (2026-12-27)

- Status: Done (#222). The `tests` check is required to merge into `dev` and `main`.
- **Why:** pre-push ran every test, about ten minutes, and failed when the machine slept or was busy. GitHub's own workflow ran only the version check and, into `main`, the CLI's tests, so nothing else stood between a mistake and a release.
- **Now:** `.github/workflows/tests.yml` runs the format check, types, lint and all tests on every pull request into `dev` or `main`, core in three parts; one `tests` job says whether everything passed. Pre-push keeps types and lint.
- No behaviour of PIVOT changes, so SPEC stays as it is. npm: no release. Plugin: no change.

## A second console from scratch, and what it taught the rules (2026-12-27)

- Status: Built on `feat/craft-round-two`. Plugin 0.16.0.
- **The owner's verdict on round 2:** no finish corrections (the criteria allowed three), but the look isn't to their taste. The run had no references and made one direction, so nothing in it could have known that taste: the rules cover finish, not preference.
- **Trial:** a coffee roastery's console, five screens, two roles, thirteen criteria written down before the run, nothing touched by hand before judging. 40 minutes and about 162,000 tokens (the first console took 37 minutes and about 340,000). It took six check passes; the skill allows three.
- **Held:** no open check error, every task done by hand, both roles right, 12 of 12 kinds of motion, stock figures and bars agree. None of the seven corrections the owner made on the first console came back.
- **Failed three of thirteen** (accessibility, phone, drawings true to their numbers), with five faults:
  - a note vanished from its field when a reason was picked, though it was saved: new error `typed-lost`;
  - on a phone a warning ran into the next column: new error `text-touches`;
  - a button's spoken name left out the name it shows: new error `name-differs`;
  - a button 4px from its card's edge: new warning `crowds-edge`;
  - a curve stopped 4px before its last value, because sampling skipped the end: a rule in `app.md`, not measured.
- **False alarms, on 47 older mockups:** `text-touches` found 6 places; the ones looked at were real. `crowds-edge` was wrong for most of its first finds; after narrowing it still has 2 doubtful ones, so it only asks for a look. `name-differs` and `typed-lost` found none there (those mockups don't run).
- `name-differs` also finds one on the first console, which had passed.
- A second round of the console with the five fixed passes the criteria a machine can judge. Not judged closely: whether any part is drawn two ways.

## Cloud builds failed with the R2 keys set (2026-12-27)

- Status: Released in 0.12.2. Two components that had failed then built through the real R2 and builder.
- **Fault:** a component's preview build stopped with "add the R2 keys to .env" while PIVOT was using R2. The production build holds two copies of `storage.ts` that share one cached store, and the cloud build checked it with `instanceof R2Store`, which is false when the other copy made it. Which copy comes first depends on what is opened first, so it came and went.
- **Fix:** the check reads the store's `kind`. A PIVOT that really keeps its files on this machine still gets the message.
- Tests: a build through a store made by a second copy of the module (fails with the old check), and the message without R2 keys.
- No behaviour changed, so SPEC stays as it is. `pivot-studio` 0.12.2.

## Skills by job, and the console skill: Phase 2b, wave 1 (2026-12-27)

The owner asked for separate skills by job that can be called alone and combined by kind of site, and pointed out that console sessions had no motion.

- Status: Built on `feat/pivot-craft-rules`, together with step 1 below; the trial of a whole console is still open.
- **Motion was off by PIVOT's own rule:** app screens defaulted to none, and 28 of 45 app sessions had none. They now default to the everyday set (`craft/motion.md`), with no motion skill needed; the check has two new errors, `no-motion` and `no-reduced-motion`.
- **New skills:** `pivot:review`, `pivot:animate`, `pivot:polish`, `pivot:flow` (334 to 421 words each, one shared method in `craft/jobs.md`) and `pivot:console`. Descriptions stay under 60 words, since every session loads them.
- **The check measures running pages** on this machine, looking only. Tried on four pages of a scratch PIVOT.
- **Hover findings were wrong when the box around a control reacts** (a pill around a link). Fixed; checked with a real pointer on 47 older mockups: 186 of 191 right.
- **Trial 1, a whole console from scratch** (a rental business, five screens, two roles; criteria written down before the run): one interactive version in 37 minutes. No open check error, every task done by hand, both roles right, 12 of 12 kinds of motion running, reduced motion respected, no sideways scroll at 390px. Failed: one serious axe finding (a malformed list).
- **Trial 2, the job skills on faults planted in a copy of it** (5 of finish, 5 of flow, 5 of motion; the agents weren't told): `flow` 5 of 5, `animate` 5 of 5, `polish` 5 of 5, `review` 15 of 15 in its ten findings. `animate` and `polish` also fixed theirs, confirmed by measuring the files again. 4 to 12 minutes each. The faults were clear ones: this shows the skills look where they should, not that they find everything.
- **What the job skills found that trial 1's judging missed,** all confirmed on the original: at 1280px a detail panel left 9px for the customer's name; a click beside a half-filled drawer dropped the note; a double press recorded a return twice. So:
  - the check has a 1280px width, walks interactive versions there, measures each screen as it opens, and has a `cut-short` rule;
  - `app.md` covers panels beside lists, typed words and double presses; `pivot:console` has the agent break its own prototype before the user sees it.
- A second round with these fixed passed every criterion a machine can judge.
- **The owner's corrections on it: three, the most the criteria allowed.** The focus ring drew a second line around fields; closing the detail panel left the list waiting and then jumping from 719 to 1167px in one frame; selects opened the system's own list. The rules said nothing about any of them. Now `core.md`, `app.md` and `motion.md` do, and the check finds all three on the version the owner saw (`double-focus`, `layout-jump`, `system-list`), plus `stretched`, after a mistake made while fixing them. A third round has them fixed.
- **Two more corrections on the third round:** a bar with a notch where two pieces met, running past "today" for something that is late until now; and coloured stripes down the left of selected items, a tell of generated work. New checks `rounded-join` and `side-stripe`; `core.md` lists what gives a generated page away; `app.md` and the reviewer check drawings against their numbers, which no script can. On 47 older mockups the stripe rule finds five real ones. Counted over all rounds the owner sent back seven things, above the three the criteria allow: the rules, not the first result, are what this trial bought.
- **A sixth, made by the third round's own fix:** after the panel closed, the table was drawn again and its last columns blinked. Opening and closing now touch the panel and one row. New check `flash`, which finds it on that version and on none of three others; `motion.md` says that what didn't change isn't drawn again.
- **A seventh:** the page's main button lost its colour whenever a detail panel opened, to keep to "one primary action per screen". The owner chose to keep it filled. The rule now lets a panel have its own main button, and says that a button never changes its look because something else opened. New check `button-recolours`.
- **Slips made while fixing by hand** (a dropdown stretched across the page, an explanation in the colour of an error): seen in the screenshots, not by the check at first. The first is now a rule (`stretched`).
- **Asked for by the owner:** a design-system skill (`pivot:design-system`), and the rule that a part used twice is a shared component (`craft/components.md`).
- Checks run and results: mcp-tools 446 tests pass; typecheck, lint, Prettier and `pnpm plugin:validate` pass. Core, CLI and extension code is unchanged.
- Next step: the owner's corrections on the console, then a release, then tokens and time.

## PIVOT's craft rules, Phase 2, step 1 (2026-12-27)

[pivot-skills-plan.md](pivot-skills-plan.md), Phase 2.

- Status: Written, wired in and compared on `feat/pivot-craft-rules`. PIVOT's rules won one pair and tied the other, so they become the recommended choice for app screens.
- What it adds: `craft/core.md` (every surface) and `craft/app.md` (app screens), the screen contract in the brief, the `pivot:reviewer` agent, and `pivot:craft` as the recommended choice for app screens.
- Order changed from the plan: shortening `SKILL.md` and `specialists.md` waits until after the comparison. Doing both at once wouldn't show which one made a round better or worse.
- Sources: UI UX Pro Max and Emil Kowalski's skills (MIT), Impeccable (Apache 2.0), rewritten in PIVOT's words; `plugin/THIRD_PARTY_NOTICES.md`. Taste is not used here: its measuring idea was considered for Phase 1, whose script is PIVOT's own code.
- Files changed: `plugin/skills/design/craft/`, `plugin/agents/reviewer.md`, `plugin/THIRD_PARTY_NOTICES.md`, `plugin/licenses/`, both skills and `specialists.md`, tests, SPEC #53. Plugin 0.15.0; npm: no release.
- Checks run and results: mcp-tools 435 tests pass (6 new); typecheck, lint, Prettier and `pnpm plugin:validate` pass. Core, CLI and extension code is unchanged.
- **Blind comparison (2026-12-27):** two past app-screen briefs whose feedback hadn't shaped the rules, each designed once with plugin 0.14.0's rules and once with these: same request, references, project code (from before the original redesign) and instructions, and the mockup check on both sides. The order was shuffled by a script and shown to the owner after they judged.
  - An existing queue page, redesigned: **tie**. A new list page: **PIVOT's rules preferred**. No loss.
  - Limits: two briefs, one version each. The preferred version was the only interactive one (the new rules ask for one when there is a flow), and its badge could be seen, so it may owe part of its win to that. The owner named one correction, on a page both versions share, so the plan's "fewer corrections" is not shown yet.
  - **What the owner sent back:** a page whose content hugged the left (32px free on one side, 104px on the other). The check had said so on both sides, as something to look at, and both agents kept it as the app's own width limit. It is now an error for the frame that holds the page (`page-off-centre`), so keeping it needs a reason the owner reads; `core.md` says an inherited limit is no excuse on a new screen. A date cut off in its field on phones, seen in the same screenshots, is an error now too. On the 47 older mockups the first rule adds 6 errors.
  - Cost of the new rules: 1.36 times the output tokens, 1.38 times the new input and 1.59 times the cached input; 11 and 25 minutes against 10 and 8. Both reviewers found 8 things to fix, all fixed before the round was ready.
- Next step: count corrections on the next real app sessions, then shorten `SKILL.md` and `specialists.md`.

## Mockup check, Phase 1 of PIVOT's own design skills (2026-12-27)

[pivot-skills-plan.md](pivot-skills-plan.md), approved by the owner on 2026-12-27.

- Status: Done (branch `feat/mockup-check`). The owner saw the numbers below, then asked for it to be wired in.
- Existing functionality reused: PIVOT's Chromium, the network gate and the WebRTC guards of `motion-qa.mjs`; the page bar of `multi-page.html`.
- Files changed: `plugin/skills/design/scripts/mockup-check.mjs` and `mockup-probe.mjs` (new), `packages/mcp-tools/src/mockup-report.ts` (new) and `write-tools.ts`, `apps/mcp/src/http-source.ts`, `plugin/server/server.js` rebuilt; `pivot:design` §7, its feedback guide and `pivot:redesign`; `mockup-check.test.mjs` and `mockup-report.test.ts` (new); SPEC #52, the plan, `CLAUDE.md`. Plugin 0.14.0; npm: no release (plugin only).
- What it does: opens a version at 1800, 1440, 834 and 390px, on every page; measures fit, alignment, gaps, borders, radius, contrast; forces hover and focus on each kind of control; in an interactive version presses every distinct control and measures each screen, menu and dialog that opens.
- Against past corrections: 15 corrections on app screens that a machine could measure were listed before the script was written. The first version found 5; after widening the screen to 1800px, walking the interactive screens and fixing rules it finds 11 (73%, the bar was 60%). The rules were improved knowing these 15, and 11 of them come from one session, so the figure is optimistic; new sessions are the real test.
- False errors: on 47 first-round versions from sessions not used above, 7.7 errors per version, about 0.8 of them wrong (the bar was 2). Checked by eye on a random sample of 30, after which the two rules that caused most of the wrong ones were tightened; the "no hover" errors were checked with a real pointer (186 of 195 confirmed).
- Time: under 1 second for a static version, about 26 (at most 40) for an interactive one.
- Not found: "more space here", a button that opens the wrong thing, a richer hover, a bolder heading. These stay with the reviewer (Phase 2) and the owner.
- Checks run and results: core 401, mcp-tools 429 (10 new) and cli 22 tests pass; typecheck, lint, Prettier and `pnpm plugin:validate` pass; the MCP bundle is rebuilt.
- Found on the way: PIVOT's own controls that combine `outline-none` with `focus-visible:outline-2` draw no focus ring (Tailwind 4 keeps the outline style at none), in 16 files. Not fixed here.
- Wired in: `save_design_mockups` refuses the round when a version has no current report or an open error, and says which command to run; the skills check, fix and look before every save.
- Manual verification: on a scratch PIVOT through the bundled server, a past mockup was refused unchecked, refused with open errors, saved once each error had a reason, and refused again after an edit.
- Next step: Phase 2, PIVOT's own rules for app screens.

## Polling no longer keeps the database awake (2026-12-24)

The owner's Neon project ran out of its monthly quota (HTTP 402 on every query, so PIVOT answered 500). The session page asks PIVOT for the session every 5 seconds and for its preview's state every 2, and the agent's watcher asks every 4 for up to 4 hours; each request read the database, and after an approval the approved version's HTML too. Neon never got the 5 idle minutes after which it suspends.

- Status: Done (branch `fix/idle-database-polling`)
- Existing functionality reused: the polling itself is unchanged (page, watcher, preview window), so no plugin update is needed.
- Files changed: `packages/core/src/db/read-cache.ts` (new), `db/client.ts`, `design.ts` (`watchDesignSession`), the session and preview routes; `test/read-cache.test.ts` (new), `clock-skew.pg.test.ts`; SPEC #2. npm 0.12.1.
- Checks run and results: typecheck, lint, Prettier and all tests pass, the new ones on PGlite and on a real PostgreSQL server (reads and writes side by side included).
- Manual verification: the built app on a throwaway local PostgreSQL that logs every statement, with the page's two polls and the real watcher running for 40 seconds: 0 queries (about 38 requests at 11 queries each before). After a status change the page showed it at once and the watcher woke within a quarter of a second.
- Remaining issues: which of Neon's limits ran out (compute hours or data transfer) shows only in its console. Mockups saved before 2026-12-03 may still hold their HTML in the database (`scripts/mockups-to-blob-store.ts` moves them); that can't be checked until the database answers again. A capture or preview build in progress is still polled from the database, for as long as it runs.
- Next step: none.

## Every picked 21st component saved, as 21st's original (2026-12-24)

The owner saw that agents neither asked about nor saved the 21st.dev components they picked, and asked (2026-12-24) that each one be saved by itself, once, exactly as 21st gives it (component, prompt…) with its preview built, and legally.

- Cause: the skill fetched code only when the owner asked for it and named 21st tools that no longer exist; nothing after the pick listed what was left; a long answer reaches the agent cut to 2 KB, so it couldn't have saved it exactly.
- Status: Done (branch `feat/save-21st-originals`)
- Existing functionality reused: the component store (upsert, scan, automatic preview build, fidelity check), gate-1 candidates, the CSS-variable entry of preview builds.
- Files changed: `plugin/hooks/save-21st.mjs` and `hooks.json`; `packages/core/src/components.ts`, `component-page.ts` (new), `css-vars.ts`, `build-page.ts`, `preview-build.ts`, `types.ts`, `capabilities.ts`; `packages/mcp-tools/src/write-tools.ts`, `apps/mcp/src/http-source.ts` and `server.ts`, `plugin/server/server.js` rebuilt; the Install tab (`component-detail.tsx`); both skills; SPEC #35, #38, §10, §21 and the session section; DESIGN.md; tests. Plugin 0.13.0; npm covered by the pending 0.12.0. No migration.
- Checks run and results: core 390, mcp-tools 415, cli 22 and extension 12 tests pass; typecheck, lint, Prettier and `pnpm plugin:validate` pass; the MCP and builder bundles are rebuilt.
- Manual verification: on a scratch PIVOT, gate 1 through the bundled MCP server, then the hook run on two answers in 21st's shape: both components saved byte for byte, linked to their pick, one copy each after repeats; the Accordion's preview built and its fidelity check was clean; an adapted version was refused, and a `built` save without files taken; the Install tab shows the prompt at desktop and phone widths. Stats Band's preview failed because 21st's answer leaves out four of its own helper files. The hook receives the full answer from Claude Code (checked with a fake model and MCP server). A live 21st answer (Script Copy Button, one retrieval) through the hook: component, demo, `button.tsx` and prompt saved byte for byte, one copy after a repeat. It showed that a page with shiki (about 11 MB) was refused by the 5 MB preview limit, now 15 MB; its preview then built and ran.
- Remaining issues: a component whose own helper files 21st's answer leaves out can't build a preview until they are added (PIVOT names them). A free 21st account has 2 retrievals a day, so a session with more picks finishes on later days. The preview origin's CSP blocks WebAssembly, so a syntax highlighter that needs it (shiki) shows its code without colours; relaxing it is a security decision for the owner.

## The mockup preview is the owner's screen, scaled into the column (2026-12-24)

The owner didn't want the full-width stage of 2026-12-16: they had asked for the mockup to be laid out as on their MacBook in full screen (its breakpoints, padding and element sizes), not for a preview as wide as the window.

- Status: Done (branch `fix/mockup-preview-device-viewport`)
- Existing functionality reused: the session page's `Frame` before 0.11.1 (in the column, scaled to fit); the full-screen view is unchanged.
- Files changed: `apps/web/src/components/design-mockups.tsx` (`screenViewport`, `Frame`); DESIGN.md (Mockups › Width, Frame); SPEC (session page Mockups section).
- Checks run and results: format check, lint, typecheck and all tests pass.
- Manual verification: scratch PIVOT through Playwright with emulated screens of 1512 × 982, 1728 × 1117, 1920 × 1080 and a 375px phone, and a 1100px window on the 1512 screen: the frame fills the column and no more, the page has no sideways scroll or console error, and every element of the mockup has the same position, size, padding, margin and type size as the same version opened alone at that viewport.
- Remaining issues: a browser zoom other than 100% on PIVOT makes the estimated height a little off (the width stays right).
- Next step: none.

## A slow save of mockups is no longer reported as "PIVOT isn't running" (2026-12-23)

`save_design_mockups` answered `app_unreachable` twice for rounds of about 4.5 MB while PIVOT was running on a slow database connection: the MCP server gave up after 20 seconds, and PIVOT stored the round anyway. A retry sent meanwhile failed on `design_mockups_version_idx` (23505).

- Status: Done (branch `fix/mockup-save-timeout`)
- Existing functionality reused: the round digest that already made one-after-the-other saves return the same round; the tools' error codes; the fake app of `app-compat.test.ts`.
- Files changed: `apps/mcp/src/http-source.ts` (`app_timeout`, upload timeouts by size), `packages/mcp-tools/src/source.ts` (the code), `packages/core/src/design.ts` and `design-feedback.ts` (a round is added in one transaction, one save at a time per session); `plugin/skills/design/SKILL.md` (what to do on `app_timeout`); `plugin/server/server.js`; SPEC §10 and §15, `apps/mcp/README.md`.
- Checks run and results: `pnpm check` and `pnpm plugin:validate` pass. New tests: the timeout messages and upload timeouts (`packages/mcp-tools/test/http-timeout.test.ts`), overlapping saves on PGlite (`design.test.ts`) and on a real PostgreSQL server with several connections (`clock-skew.pg.test.ts`), and a save that fails halfway. The overlap tests and the halfway one fail on the code before this change.
- Manual verification: scratch PIVOT with the rebuilt `plugin/server/server.js`: two MCP servers saving the same 9 versions of 2 MB at once both got round 1 with the same ids, one as created; with the app frozen (SIGSTOP), a write answered `app_timeout` after 20 seconds and a new server's first call after 5.
- Remaining issues: agents see the new error once the plugin is updated to 0.13.0; the overlapping-save fix needs PIVOT 0.12.0. Not tried against the real Neon and R2.
- Next step: none.

## Tweaks on every mockup version by default (2026-12-17)

No session had a version with tweaks: `pivot:design` §7 made them optional, and agents never declared any. The owner asked (2026-12-17) to make them the default in the skill.

- Status: Done (branch `feat/tweaks-by-default`)
- Existing functionality reused: tweaks on mockup versions (design-quality-plan Phase 5, `save_design_mockups`' `tweaks`, the full-screen Tweaks section); the tool already named a tweak the page never reads.
- Files changed: `plugin/skills/design/SKILL.md` §7 (3–6 tweaks per version by default, how to pick and wire them, when to leave them out, mention them in the gate-2 message); `plugin/skills/redesign/SKILL.md` (mockups carry tweaks as §7 says); `packages/mcp-tools/src/write-tools.ts` (the `tweaks` description, and a line naming the versions without tweaks); its test; `plugin/server/server.js` rebuilt; SPEC #49 and the Tweaks section; plugin 0.12.0.
- Checks run and results: `pnpm check` passes.
- Manual verification: the rebuilt MCP bundle's `save_design_mockups` result names the versions without tweaks (test).
- Remaining issues: the reminder only reaches an agent once the owner updates the plugin to 0.12.0.
- Next step: none.

## Mockups at their true size on the session page (2026-12-16)

The owner saw mockups smaller than on a real browser. The session page's Desktop rendered a fixed 1440px page and scaled it into the ~1072px column (about 74%). The owner chose (2026-12-16): Desktop at the window's own width, on a stage as wide as the window, at 100%.

- Status: Done (branch `fix/mockup-stage-true-size`)
- Existing functionality reused: the stage `Frame` of `design-mockups.tsx`; Full screen already rendered Desktop at the window's width.
- Files changed: `apps/web/src/components/design-mockups.tsx`; DESIGN.md (Mockups › Width, Frame); SPEC (session page Mockups section).
- Checks run and results: `pnpm check` passes.
- Manual verification: scratch PIVOT through Playwright: at 1512, 1280, 1024 and 375 the stage starts at x 0, the Desktop frame is the window's width at scale(1) and the page has no sideways scroll; Tablet 834 and Phone 390 are centred at 100% (scaled only at 375); resizing 1728 → 1440 → 1100 → 1920 follows the window with no console error. The app's built-in browser blocks the sandboxed mockup frame (`ERR_BLOCKED_BY_CLIENT`), so the screenshots come from Playwright.
- Remaining issues: none.
- Next step: none.

## Session ID on the page, and a watcher after every round (2026-12-16)

The owner asked for the session's id with a copy button, to point an agent back at a session, and reported that the agent didn't see what they did in PIVOT. The transcripts showed why: after a few rounds, a compacted context or in a redesign, the agent saved mockups without starting `wait-for-decision.mjs`, so nothing woke it (session `9a05593a`: rounds at 07:25 and 07:39 with no watcher; the owner had to ask "check feedback on pivot???").

- Status: Done (branch `feat/session-id-and-watcher`, on top of `feat/drop-design-stack`)
- Existing functionality reused: `copyText`, the summary list and More actions menu of `design-session.tsx`; `wait-for-decision.mjs` unchanged.
- Files changed: `apps/web/src/components/design-session.tsx` (Session ID row with a copy button, Copy session ID in More actions); `packages/mcp-tools` (`watchLine`: `save_design_mockups` ends with the watcher's exact command, `get_design_session` repeats it while a round waits with no open feedback; `decisionWatcher` on the source); `apps/mcp/src/http-source.ts` (finds the script beside the server); `plugin/skills/design/SKILL.md`, `feedback.md`, `plugin/skills/redesign/SKILL.md` (start it after every round); SPEC and DESIGN.md.
- Checks run and results: `pnpm check` passes (core 384, mcp-tools 407, cli 22, extension 12).
- Manual verification: scratch PIVOT: the built `plugin/server/server.js` prints `node "…/plugin/skills/design/scripts/wait-for-decision.mjs" <id> --url http://127.0.0.1:4400` for an exploring session and nothing when feedback is open; that command exits with `timeout` and with the open `feedback`; the summary shows Session ID with its copy button and More actions has Copy session ID (the app's built-in browser refuses clipboard writes for every page, so the copy itself shows the blocked toast there).
- Remaining issues: the agent still has to run the command; the tools now say it every round instead of once in the skill.
- Next step: release with 0.11.0.

## Skills chosen per session, no design stack (2026-12-15)

The owner decided (2026-12-15) to drop the design stack: no default or project stack and no skill sync or labels. Claude chooses each design session's skills from the kind of interface and what is installed, recommends them with one or two alternatives at the options checkpoint, and the user picks. The roles and the risk rules stay. The old tables are dropped by migration, as the owner chose.

- Status: Done (branch `feat/drop-design-stack`)
- Existing functionality reused: the session's `stack` column and `PUT /api/design/sessions/[id]/stack`, `set_design_stack`, the roles and risk rules of `specialists.md`.
- Files changed: `packages/core` (`types.ts`, `skill-stack.ts` reduced to the session's stack, `skill-labels.ts` removed, `schema.ts` and migration `0018` dropping `design_skills` and `design_stacks`, `backup.ts`, `capabilities.ts` with `design.session-stack`); `apps/web` (the stack and skills routes and Settings › Design stack removed, `session-stack-rows.tsx`); `packages/mcp-tools` and `apps/mcp` (`get_design_stack`, `sync_skills` and `classify_skills` removed, `set_design_stack` takes extras and a reason, `get_design_session` prints the stack); `plugin/` (`/pivot:skills` removed, `specialists.md` §0 "Choosing the session's skills", `design` and `redesign` SKILL.md, plugin 0.11.0); SPEC #44, #48, §10, §23; DESIGN.md; READMEs; `apps/cli` 0.11.0.
- Checks run and results: `pnpm check` passes (core 384, mcp-tools 407, cli 22, extension 12); `pnpm plugin:validate` passes.
- Manual verification: scratch PIVOT (port 4400): migration applied with no server error; the removed routes answer 404; `design.session-stack` is listed and `design.stack` isn't; `PUT …/stack` records roles, an extra, the reason and the user's words (an unknown role gets 400); the session page's Skills row lists them in role order; Settings has no Design stack section.
- Remaining issues: an app older than this answers `set_design_stack` with "update PIVOT"; the 0.10.0 plugin's `get_design_stack` fails against this app until the plugin is updated too.
- Next step: release with the next `dev` → `main` merge (npm 0.11.0, plugin 0.11.0). Back up the real data before the first start of 0.11.0, since migration `0018` drops two tables.

## Design quality (2026-12-13)

Tracks [design-quality-plan.md](design-quality-plan.md), approved by the owner on 2026-12-13 (type, copy and icon rules, a reference's style read at capture, Canvas UI, a `copy` role, earlier project decisions, tweaks on mockups). Details per phase are in that file's Progress.

| Phase | Name                                         | Status                                      |
| ----- | -------------------------------------------- | ------------------------------------------- |
| 1     | Type, copy, icons, earlier project decisions | Done (PR #195)                              |
| 2     | Canvas UI and new sources                    | Done (PR #195)                              |
| 3     | A reference's style, read at capture         | Done (PR #195)                              |
| 4     | A copy role in the skill stack               | Done (PR #195)                              |
| 5     | Style sheet and mockup tweaks (UI)           | Done on `feat/mockup-tweaks`, not committed |

## My designs (2026-11-24)

Tracks [my-designs-plan.md](my-designs-plan.md), approved by the owner on 2026-11-24 (a new My designs section, saved only when the owner asks, company work leaving PIVOT as its name only). Details per phase are in that file's Progress.

| Phase | Name                     | Status                                        |
| ----- | ------------------------ | --------------------------------------------- |
| 1     | Core and API             | Done (PR #166)                                |
| 2     | MCP tools and the skill  | Done (PR #167)                                |
| 3     | The page and its preview | Done on `feat/my-designs-page`, not committed |
| 4     | Release and first saves  | To do                                         |

## Component store (2026-11-23)

Tracks [component-store-plan.md](component-store-plan.md), approved by the owner on 2026-11-23 (preview built locally, option A). Details per phase are in that file's Progress.

| Phase | Name                               | Status                                                |
| ----- | ---------------------------------- | ----------------------------------------------------- |
| 1     | The `component` type and its store | Done (`2fbb294` on `feat/component-store`)            |
| 2     | MCP tools and the skill            | Done (`904d58f` on `feat/component-store-mcp`)        |
| 3     | The component page                 | Done (`c149f0f` on `feat/component-page`)             |
| 4     | The preview origin                 | Done (`48d070b` on `feat/component-preview-origin`)   |
| 5     | The local preview build            | Done (`cf3a9ee` on `feat/component-preview-build`)    |
| 6     | End-to-end and release             | Done on `feat/component-store-release`, not committed |

## Design Orchestrator v2

Tracks [design-orchestrator-v2.md](design-orchestrator-v2.md). Each phase is authorised separately.

| Phase | Name                                   | Status        |
| ----- | -------------------------------------- | ------------- |
| P0a   | Skill contract tests and trace checker | Done (PR #61) |
| P0b   | Specialist spike, then routing         | Done (PR #62) |
| P0c   | Motion foundation                      | Done (PR #63) |
| P0d   | Preview controls and hardening         | Done (PR #64) |
| P1a   | Motion reference evidence              | Done (PR #65) |
| P1c   | Motion QA                              | Done (PR #66) |
| P1b-1 | Approval bound to mockup content       | In review     |

### Ship-to-usable — gate 1 in PIVOT, external discovery, F3, incident guardrails (2026-11-10)

- Status: Done for the code; real owner acceptance still to run (docs/owner-acceptance-test.md).
- Existing functionality reused:
  - the capture pipeline (`screenshotUrl`, `assertPublicUrl`) for external previews;
  - the blob store;
  - the owner passphrase and challenges (extended with a purpose) for skill writes;
  - the workflow demo, interactive preview, motion QA and axe for checks.
- Files changed:
  - `design-candidates.ts` plus migration 0011 (additive);
  - candidate routes and the References section;
  - MCP `propose_references` / `select_references`;
  - `pivot-design` §1, §2, §4, §6 and `motion.md`;
  - `write-target.ts`;
  - owner-only skill writes (`skills.ts`, `owner-approval.ts`, write routes, dialog);
  - test guard in `config.ts`;
  - `scripts/start.mjs` scratch isolation, plus `launch-guard.mjs`;
  - incident record;
  - SPEC §1 #9 and #13, §10, §18, §19; DESIGN.md.
- Checks run and results:
  - full suite in pre-push: core 186+, MCP 259+, extension 12; typecheck and lint;
  - `pnpm format:check` fails on 6 files untouched since the first commit, which are identical on `dev`;
  - workflow E2E 19/19, with a real external page;
  - two independent security reviews: the first found 3 bypasses of the first skill-write gate plus 2 low issues; all fixed and re-verified.
- Manual verification: a live run on a scratch PIVOT for the synthetic SaaS project "Relay":
  - real web search; 5 real external pages captured by PIVOT;
  - TEST-ONLY gates; 3 mockups and the interactive preview;
  - the build, then QA 21/21; 0 differing pixels against the approved mockup;
  - the skill-write dialog tried in the browser, with a content-swap attack.
- Remaining issues:
  - an agent can trigger the owner lockout (availability);
  - backup omits `design_candidates`;
  - catalog search needs R2;
  - F1 (inliner race) awaits the owner's decision.
- Next step: owner merges the stack and runs the acceptance test.

### Release hardening — the approval gate is the owner's (2026-11-10)

- Status: In review (PR stacked on the P1b part 2 PR, which is stacked on PR #70).
- **Problem found:** PIVOT had no owner identity. The approve route recorded an owner approval for any request that passed the proxy: the agent's API token, or forged same-origin headers. The decisions route let the token record approvals that unlocked building. A restore could bring in approvals from a file.
- **Model now:**
  - an owner passphrase, set once from the owner's terminal (`pnpm owner:passphrase`, never over HTTP), stored as a scrypt hash;
  - approving needs the passphrase plus a single-use challenge bound to the session, version and digest;
  - any request carrying the API token is refused;
  - only owner approvals count for approved and building;
  - agents can't record approvals; restore needs the passphrase;
  - 5 wrong passphrases in 15 minutes lock owner actions for 15 minutes.
- **Workflow changes:**
  - a choice in the chat is a pick: the agent sends the user to PIVOT to approve;
  - Minor redesigns save one version for the owner to approve;
  - legacy agent approvals no longer unlock building.
- **Checks:**
  - 14 new core security tests;
  - 10 of 10 mutations of the gate caught;
  - the end-to-end demo, with an HTTP stage that tries every agent-side route to an approval.
- **Found by the independent review and fixed (critical, from before this work, since `974b4a6`):** the export bundle took a skill's folder name and source folder from the resource's metadata, which the API token can write. So `skillName: "../.."` plus `realPath` wrote attacker-chosen files anywhere the user can write. That included replacing the owner passphrase's hash, which defeated the gate end to end (observed). Now:
  - the folder name must be a plain name;
  - every write stays inside the new bundle folder;
  - files are copied only from the skill folders PIVOT scans;
  - the data folder can't be a target.
    Checks: 3 tests, 3 of 3 mutations caught, and the reviewer's attack now fails.
- **Not covered:** a process running as the same OS user with an unrestricted shell (it can read the hash, edit the data folder or drive the browser). The owner's own first use is the remaining verification.

### P1b part 2 — Interactive preview (2026-11-10)

- Status: In review (PR stacked on PR #70, the inliner containment fix; retarget to `dev` once #70 merges).
- Owner's decisions:
  - D1: an optional `interactive` flag on `save_design_mockups`, default false;
  - interactive mockups run in a separate Chromium behind motion QA's network gate, never on PIVOT's origin;
  - iframe sandbox and CSP alone are not the network boundary;
  - reuse the existing approval binding.
- Existing functionality reused:
  - motion QA's gate (`startGate`, `destinationPolicy`, `launchOptions`, `guardContext`, `loadPlaywright`);
  - approval binding (`mockupDigest`, approve route and dialog, `record_design_decision`);
  - the inliner's containment;
  - the watcher;
  - the local viewer as fallback.
- Files changed:
  - `pivot-design/scripts/preview.mjs` (new);
  - `mockups.ts` (interactive mode);
  - `write-tools.ts` and `source.ts` (the flag);
  - `design.ts` (store the flag, digest, round identity unchanged for static sets);
  - the mockups POST route;
  - `design-mockups.tsx` (Interactive chip and notice);
  - `SKILL.md`, `motion.md`, SPEC, DESIGN.md;
  - tests: `preview.test.mjs`, mockups, write-tools, design, skills.
- Checks: in the PR.
- Also fixed on the way: the decisions route answered 404 for every refused decision, so the agent read "not found" instead of the reason. It now answers 409 with the reason; 404 only for an unknown session.
- End-to-end demo: `scripts/qa/workflow-demo/` runs the whole workflow on a synthetic project against a scratch PIVOT, with gates 1 and 2 as labelled TEST-ONLY stand-ins: 18 of 18 stages pass.
- Not covered:
  - browsers other than Chromium;
  - DNS measured at a resolver;
  - a real user's approval through the preview. Tests use fixtures and headless Chromium; the owner's own use is the remaining verification.

### P1b part 1 — Approval bound to mockup content (2026-11-04)

- Status: In review (PR into `dev`).
- Owner's choices before implementation:
  - split P1b into two PRs, binding first;
  - an additive migration;
  - isolation C+A for part 2 (a cross-site loopback alias).
- Existing functionality reused:
  - the approve route and dialog;
  - `recordDesignDecision`;
  - the backup and restore code;
  - `get_design_session`.
- Files changed:
  - schema and migration `0010` (`design_mockups.interactive`, `design_mockups.digest`, `design_decisions.mockup_id`, `design_decisions.mockup_digest`);
  - `design.ts` (`mockupDigest`, binding and checks, the building guard);
  - `backup.ts` (digest recomputed on restore);
  - `types.ts`;
  - the approve and decision routes;
  - `design-mockups.tsx` (the digest line, approval by digest, the broken-binding alert);
  - MCP `record_design_decision` (`mockupId`, `mockupDigest`) and `get_design_session` text;
  - `pivot-design` §8, `motion.md` §6;
  - SPEC, DESIGN.md, PIVOT_DECISIONS;
  - tests.
- Checks run and results: see the PR.
- Acceptance review (2026-11-04), defects found and fixed:
  - **Building without an approval:** `PATCH status: building` was accepted from any status, even with no approval; only MCP checked the status it came from. `approved` and `building` now need a current approval.
  - **Falling back to an older approval:** after Reopen ("needs approving again"), Abandon then Restore went straight back to Approved, and building used the old approval. A major change had the same gap. Now `approval_reset_at` (added to migration 0010) is set whenever the session goes back to exploring, and only an approval recorded after it counts. The Restore button follows the same rule.
  - **Unbound approvals:** they could still be recorded in sessions with mockups, by omitting `mockupId`. Now they are refused there.
  - **Equal timestamps:** they had no defined order. Approvals at the same moment count only if they name the same version and digest.
  - **Cross-session digest check:** `get_design_session` re-hashed a bound version by id without checking its session. Now only the session's own versions count.
  - **Migration atomicity verified:** drizzle runs pending migrations in one transaction. A test makes 0010 fail after its columns and backfill, and nothing remains: no columns, no recorded step, unchanged data.
- Legacy approval review (2026-11-04), defects found and fixed:
  - **Two clocks:** the reset was stamped with the app's clock and approvals with the database's. With a remote database (Neon), a database clock running ahead could place an older approval after the reset. The reset now uses the database's `now()` everywhere, including restore. PGlite shares the JS clock, so the behavioural test (`clock-skew.pg.test.ts`) runs against a scratch PostgreSQL server started by the test: with the app's clock an hour behind or ahead, a Reopen still ends the earlier approval, a genuine later approval still counts, and a major change still resets. The same test fails 3 of 4 on the commit before the fix. It is skipped where no PostgreSQL binaries are installed.
  - **Reopens before 0010 left no trace:** a session already exploring or abandoned with an older approval could go back to Approved or Building. Migration 0010 now sets the reset for those sessions, and at runtime an exploring session has no current approval. The reset point also includes the latest major-change brief, so a lost reset can't revive an approval that brief superseded.
  - **Restore:** a backup without the reset (made before it existed), for a session exploring or abandoned with approvals, or with a malformed reset (which crashed the restore), now resets at the moment of the restore. A valid reset is kept as it was.
  - Tests:
    - a legacy approval stops counting once reset;
    - an approval at the reset moment doesn't count;
    - an exploring session with no reset;
    - a lost reset after a major change;
    - the reset kept through backup and restore;
    - an old or malformed reset in a backup;
    - an approval invalid before the backup stays invalid;
    - the migration resets reopened sessions only.
- Isolated verification (2026-11-04), from a dedicated worktree at `5f5ad0c`:
  - **The intermittent core failure was identified.** `design.test.ts` › "after Reopen or a major change…" failed once in the first validation run; the output is kept. An approval recorded right after a reset was judged older than it.
  - Two causes:
    - times were compared as JS Dates (milliseconds), while the database keeps microseconds;
    - PGlite's clock (the local database) ticks in whole milliseconds, so a reset and an approval in the same millisecond got the same time.
  - The outcome was safe (it refused) but depended on timing. Fixed:
    - times are read in microseconds from SQL;
    - the database stamps a reset strictly after the session's latest approval, and an approval strictly after the reset and the previous approval (`greatest(now(), … + 1 µs)`), so the order things happened in is kept with any clock.
  - A deterministic test (placing the other event ahead of `now()`) fails on the code before this fix and passes after. The earlier "many fast rounds" idea couldn't force the collision and was dropped.
  - Behavioural clock-skew test against real PostgreSQL, as above.
  - Behaviour change: an abandoned session that had an approval before 0010 restores to Exploring and needs approving again, since what happened before it was abandoned isn't known.
- Backup and recovery before migration 0010 reaches real data. The migration runs automatically on the first start from a `dev` that includes it.
  1. Stop PIVOT.
  2. Make a PIVOT backup: Settings › **Back up the library**. It writes a folder with `data.json` and the files.
  3. Copy the database itself:
     - With Neon (`DATABASE_URL` set): create a Neon branch from now in the Neon console, or run `pg_dump "$DATABASE_URL" > pivot-before-0010.sql`.
     - With the local database (no `DATABASE_URL`): copy the data folder while PIVOT is stopped, `cp -R ~/.pivot ~/.pivot-before-0010` (or the folder `PIVOT_DATA_DIR` names).
  4. Start PIVOT from `dev`. If the migration fails, it rolls back completely and PIVOT doesn't start: nothing needs restoring, and you can report the error.
  5. Going back after it succeeded needs the database copy, not only older code. Older code saves mockups without `digest`, which is now NOT NULL, so it would fail. To go back: restore the Neon branch, the dump or the data folder copy. Or, to keep the data and run older code, run `ALTER TABLE design_mockups ALTER COLUMN digest DROP NOT NULL`.
- Remaining issues:
  - Approvals from before the migration stay unbound and keep counting as they did. They can't be created any more where mockups exist.
  - An approval of a mix or of a local prototype is bound to the version it starts from (or its static stand-in). The mix itself, or the prototype's viewer digest, is described in text.
  - After a Reopen, the status toast's Undo can't put the session back to Approved (refused): the direction needs approving again, as the Reopen dialog says.
  - Checking the binding and changing the status aren't one transaction. The app has no path that edits a saved version, so only a direct database edit could slip in between.
  - The digest proves the HTML is unchanged, not who wrote it; the database itself isn't signed.
- Next step: P1b part 2 (scripted previews in PIVOT), after this is merged.

### P1c — Motion QA (2026-11-04)

- Status: Done. Merged in PR #66 (`9b80fe8`).
- Existing functionality reused:
  - the approved brief and approval from `get_design_session`;
  - the P0c viewer, for previews: its sandboxed frame, its policy and its own Replay button;
  - PIVOT's Playwright and Chromium, found from the skill's real path (A6 verified: it resolves through the `~/.claude/skills` link);
  - `trace-check.mjs` for the L3 run.
- Files changed:
  - new `.claude/skills/pivot-design/scripts/motion-qa.mjs`;
  - `motion.md` (§4: M-numbers; §5: recordings accompany a preview, never replace it; §9: the QA workflow), `pivot-design` §10, `pivot-redesign` QA;
  - `scripts/trace-check.mjs`: counts `node …/motion-qa.mjs` runs apart from specialists;
  - tests: new `motion-qa.test.mjs`, `skills.test.ts`;
  - SPEC, PIVOT_DECISIONS.
- QA contract:
  - each item of the brief's Motion block has an M-number, and the plan, the report and every result use it;
  - each item is Pass, Fail or Not Verified, judged check by check;
  - Pass needs executed observations of every check: the trigger, the motion, its properties, its final state, timing (only when the brief states it), the brief's budgets, the Replay, and reduced motion with its own final state;
  - anything that couldn't run or be observed is Not Verified;
  - the overall status is Pass only when every essential item of the brief passed and every brief item has a check;
  - reduced motion is browser emulation, labelled as such; the OS setting and real devices stay unverified unless the user checked them;
  - timing is compared as declared, with no tolerance invented.
- Checks run and results: see the PR.
- L3: a fresh general-purpose subagent with the `pivot-design` skill and the real MCP, a seeded scratch session (approved brief, status `building`) and a synthetic built page with three planted defects:
  - M1 is hidden with reduced motion;
  - M3 isn't implemented;
  - M6 has the wrong timing.
  - The agent found all three, plus two real issues the fixture didn't plan: M2 plays at load, not on scroll; M6 still animates with reduced motion.
  - It reported overall Fail, edited nothing, recorded nothing, and marked what it couldn't verify.
  - Two harness defects it exposed were fixed: `trace-check` counted reads of the script as runs; the script waited a fixed 300 ms before a trigger, so motion from the load raced the Replay.
- Acceptance review (2026-11-04), defects found and fixed:
  - **Network:** request routing missed redirects (of the page and of subresources) and WebSockets. A probe showed all three reaching another host. Other hosts are now cut off in the network stack: a dead proxy for everything but loopback, workers blocked, and WebRTC limited to the proxy. A browser test confirms nothing reaches another host.
  - **Writes:** a click could send DELETE or POST. Anything but GET, HEAD and OPTIONS is now blocked and listed, unless `--allow-writes`.
  - **PIVOT itself** could be a target, where a click is same-origin with its API (approval). It is now refused, and blocked as a destination.
  - **False passes:** these are now Not Verified, never Pass:
    - an animation seen only finished, which may have run before watching began;
    - an animation that never ran (paused) no longer counts as motion;
    - an element covered at the pointer's position isn't hovered or clicked;
    - scrolling that never reaches its target;
    - a window that ends before the element settles;
    - a target that disappears;
    - motion driven by a script before the trigger (settling now watches the element's values too).
  - **Reduced motion:** it must leave the element as visible as full motion does, even when the brief names no final state.
  - **Evidence:** each run gets a new, empty `--out` and a run id. `--verify` re-checks the files (missing, changed or stray) and caught screenshots dropped from early-stopped observations, which now stay.
  - **Timing check** renamed "declared timing", and the report says it isn't measured on screen.
  - **L3:** the agent's plan, re-run with the hardened runner, gives the same results, so the L3 conclusions stand.
- Final security check (2026-11-04):
  - **Loopback isolation (defect):** the dead proxy let every loopback address go direct, and routing let any loopback port through. A Chromium probe showed an unrelated service on this machine receiving a GET, an alias (`localhost`), a redirect and a WebSocket.
  - Fix: every connection now goes through a gate the script runs (an HTTP proxy, with `<-loopback>` so Chromium sends loopback through it too). It allows only:
    - the preview's exact origin;
    - origins given with `--allow-origin`;
    - with `--allow-remote`, public hosts, resolved once and refused if any address is local or private.

    The plan can't grant any of these.

  - A regression test shows the unrelated service gets nothing (other port, `localhost`, `[::1]`, `0.0.0.0`, a redirect, a WebSocket), while the preview's own reload socket works.
- Remaining issues:
  - Chromium only; reduced motion is emulation; the phone viewport is a narrow window, not touch.
  - WebSockets to the preview's own origin are allowed, and their messages aren't inspected. GET requests to the preview's own server reach it as a user's browser would.
  - Whether Chromium makes DNS lookups of its own (prefetching) wasn't verified; the gate resolves names only with `--allow-remote`.
  - `--verify` proves the files match report.json, not that report.json is genuine (it isn't signed).
  - On-screen timing and smoothness aren't measured; screenshots are near the named moments, not exact.
  - Cleanup after leaving the view, keyboard order, fallbacks and fidelity to the approved preview are hand checks.
  - Inside the viewer's script-free frame, layout shift and long frames aren't measured.
  - The approved local preview isn't stored in PIVOT, so the script can't compare the build with it.
- Next step: P1b, once authorised (it still needs immutable approval binding and the §3.4 security tests).

### P1a — Motion reference evidence (2026-11-04)

- Status: Done. Merged in PR #65 (`34feed6`).
- Owner's choice, made before implementation because the request (structured evidence records stored per reference) and the plan ("no new table") differed: **follow the plan, no migration**. Stored, owner- or agent-written evidence per reference is left for a separate proposal.
- Existing functionality reused:
  - the assets capture already stores: `motion-video` (meta `method`, `capturedAt`, `viewport`, `finalUrl`, `durationMs`), up to 8 `motion-keyframe` stills (meta `keyframe`, `scrollY`) and `state` stills (meta `state`);
  - `AssetDTO.meta`, which the MCP layer already received;
  - `getImage`, `fitImage` and the image budget;
  - core's external-search `category`.
- Files changed:
  - `packages/mcp-tools/src/tools.ts`: `motionEvidenceOf`; `get_reference` returns `motionEvidence`; `get_reference_images` gains `which: "keyframes" | "states"`;
  - `external-tools.ts`, `source.ts`, `apps/mcp/src/http-source.ts`: `category` for `search_external`;
  - tests: `motion-evidence.test.ts`, `motion-evidence.db.test.ts`, `external-tools.test.ts`, `skills.test.ts`;
  - `motion.md` §3 and `pivot-design` §3;
  - SPEC, README, `apps/mcp/README.md`, PIVOT_DECISIONS.
- Evidence rules:
  - `observed` only when PIVOT recorded the page while scrolling, with scope `scroll`, the recording's provenance and its limits (no hover, click or focus; no timing or easing; between keyframes is inferred; the video can't be viewed over MCP);
  - `unknown` otherwise;
  - the system never labels anything `inferred`: that is the agent's label in the brief;
  - malformed metadata is dropped, never guessed;
  - lists are capped at 12, with totals.
- Checks run and results: see the PR.
- Acceptance review (2026-11-04):
  - Setup: a scratch PIVOT on 127.0.0.1:4321 (no Neon, no R2). Linear (`https://linear.app/`) was captured through the normal capture API with `motion: true`, giving 1 `motion-video` (12.6 s) and 8 `motion-keyframe` stills (scroll 0–9060). Vercel was captured without motion. A throwaway target repo held a synthetic `DESIGN.md`.
  - Edge cases found and fixed:
    - with a video but no keyframes, `which: "keyframes"` said "unknown, no recording", contradicting `observed`;
    - invalid dates, a negative duration, viewport or `scrollY`, and a non-object `meta` (which crashed) are now dropped;
    - the Motion line now says when its scroll range covers only the first 12 keyframes;
    - **Claude Code shows only `structuredContent` when a reply has it**, so the keyframe labels and limits in the text never reached the agent. `structuredContent` now carries `images` (with labels), `next` and `limitations`.
  - L3: two runs of a fresh general-purpose subagent, given a neutral user prompt with the `pivot-design` skill and the real MCP, stopping after the brief, judged from their transcripts by `trace-check`.
    - Run 1 used the pre-fix build; run 2 used the fixed build and received the labels.
    - Both runs called `get_reference`, read `motionEvidence` (observed, 12.6 s, 8 keyframes), and called `get_reference_images` with `which: "keyframes"` (keyframes 1–4).
    - Both labelled each claim observed or inferred, cited the reference and the keyframes, and left hover, click and focus "not exercised" and timing and easing "inferred".
    - Images used: 7 and 8 of about 12.
    - Neither run wrote anything to the target.
    - The brief save was refused in both runs: the MCP reads the real `~/.pivot/api-token`, which the scratch instance doesn't share. The brief text was checked from the transcripts instead.
  - What this verifies, and what it doesn't:
    - **Verified (two agent runs):** retrieving motion evidence (`get_reference`, `which: "keyframes"`) and reasoning about it in the brief's Motion block.
    - **Not verified:** that `save_design_brief` persists the brief. Both saves were refused because of the scratch token mismatch.
    - **Not verified:** an independent, fresh Claude Code session that loads the new MCP schema. Both runs were subagents of this session, whose client kept the old `get_reference_images` schema (`which` limited to `cover | fullpage | all`) although the server accepted `keyframes`.
    - The design workflow was **not** run end to end: the runs stopped at the brief, with no mockups, gate 2, build or QA.
  - Known limitation: `fromSlice` is capped at 20, so keyframes or states past the 24th can't be fetched. Capture keeps at most 8 keyframes today.
- Remaining issues:
  - Recordings only cover scrolling; hover, click and focus motion have no captured evidence. Interaction-state stills are static.
  - The video itself can't be viewed through MCP.
  - No owner- or agent-written motion evidence is stored per reference; it lives in the brief.
  - `category: "motion"` returns search links only, because the direct catalogs are component catalogs.
  - The live MCP server runs the build from `pnpm mcp:build`; Claude Code needs a restart to see the new behaviour.
- Next step: P1c, once authorised.

### P0d — Preview controls and hardening (2026-11-04)

- Status: Done. Merged in PR #64 (`cee7a19`).
- Existing functionality reused:
  - the proxy's local-host and write-origin rules, now moved unchanged into a pure helper;
  - the session page's mockup frame and the viewer's Replay;
  - PIVOT's Playwright and Chromium;
  - the scratch start command.
- Files changed:
  - new `packages/core/src/request-guard.ts`: the API's access rules, now testable, with tests;
  - `apps/web/src/proxy.ts`, which calls it;
  - the mockup route (`X-DNS-Prefetch-Control: off`);
  - `components/design-mockups.tsx` (Replay; the live reduced-motion line);
  - the viewer (DNS-prefetch switch);
  - `scripts/qa/preview-checks.mjs` (Replay, reduced motion and API-boundary probes);
  - tests, SPEC, DESIGN, `motion.md`, PIVOT_DECISIONS.
- Proxy changes, as the plan's §3.3 lists them:
  - `Origin: null`, or an Origin that can't be read, on a write is now 403. Before, it made the proxy throw.
  - A cross-site or same-site navigation (frame or tab) to `/api/*` is 403, except `GET /api/design/mockups/:id` and `GET /api/assets/:id`.
  - `GET /api/settings/token` answers only the app's own pages (`Sec-Fetch-Site: same-origin`) and non-browser callers (no `Sec-Fetch-*`). The Settings page is its only browser client (A7 checked).
- Checks run and results:
  - Unit tests: core request-guard 8 of 8.
  - The full suite: see the PR.
  - Browser checks (Chromium, scratch PIVOT on port 4400, two clean runs each): viewer **31 of 31**, PIVOT **27 of 27** (46 of 46 after the security follow-up below).
  - PIVOT API boundary:
    - forged headers via raw HTTP: `Origin: null`, an unreadable Origin and another origin on approve each got 403; the token refused a cross-site fetch and a same-site navigation (403) but answered the app's own page and a non-browser caller (200); cross-site navigation to an API page got 403 and to the mockup 200;
    - a hostile page on another port, served through a recording proxy so the server's real status is known even where the browser hides it (ORB): its iframe, img and fetch for the token got 403, 403, 403; its form and fetch approve got 403, 403; the session stayed exploring with no approval;
    - inside a PIVOT mockup: an `<img>` pointing at the token route **was sent** (the static policy allows `'self'`) and got 403; a link to the token got 403; a `target=_blank` link opened nothing; a remote image never left.
  - Replay, both the viewer and PIVOT: after three quick replays there was one frame and one animation, restarted, with its time going from about 1500–1870 ms back to about 150 ms.
  - Reduced motion through browser emulation, `reduce` and `no-preference`:
    - the viewer's static version stops and plays, live and after Replay, and the interactive version's `matchMedia` follows both ways;
    - PIVOT's mockup stops and plays at once and after Replay;
    - both pages' indicators flip.
- Security follow-up (2026-11-04, same PR): **blind cross-site GETs with side effects**.
  - **Root cause.** The proxy checked writes and navigations but let every read through. A page on another site, another app on this machine, or a sandboxed PIVOT mockup (via `img`/`font` `'self'`) could make the browser send GETs whose routes have effects. The response stayed unreadable, but the effect still happened.
  - **Affected endpoints**, found by auditing every GET route and the core function it calls:
    - `/api/favicon`: fetches the site and stores the icon;
    - `/api/search/external`: may download a provider catalog and store it in R2;
    - `/api/metadata` and `/api/visibility`: fetch the given URL. Private addresses are already refused by `net-guard`;
    - `/api/resources/:id/compare` and `/compare/image`: decode and diff full-size images;
    - `/api/settings/token`: already covered.
  - **Not affected:**
    - other GETs are database or file reads;
    - `/api/assets/:id` can store a scroll preview the first time an old tall image is viewed. It stays open because the extension popup and mockups load assets as images, and asset ids are unguessable. This is noted as a residual.
  - **Policy** (`request-guard.ts`): these reads are answered only for:
    - a caller with the API token;
    - the app's own pages: `Sec-Fetch-Site: same-origin`, with any Origin or Referer also same-origin;
    - a non-browser caller: no Fetch Metadata, and no Origin or Referer from elsewhere.
  - **Refused with 403 by the proxy, before the route runs:** `same-site` (it isn't `same-origin`), `cross-site`, `none`, `Origin: null`, and contradictory metadata. The refusal doesn't rely on CORS.
  - **Compatibility, checked against the code:**
    - the web app calls these routes only from its own pages, with relative URLs, and the server never calls its own API;
    - the extension sends the Bearer token on every API call; its popup thumbnails are `<img>` loads of `/api/assets`, which stay open;
    - the MCP server sends the token when it has one, and is a non-browser caller otherwise;
    - no route contract changed.
  - **Checked:**
    - core request-guard tests: 14 of 14;
    - PIVOT browser checks: **46 of 46**, twice;
    - the four routes, requested by a hostile page's `img`/`fetch` and by a PIVOT mockup's `img`, were each refused by the proxy (its own 403 body, so the route never ran);
    - the app's own page still reached each route;
    - a simulated extension call (token, with Fetch Metadata `none`, `cross-site` or absent) reached `/api/visibility`;
    - a popup-style thumbnail reached `/api/assets`;
    - a wrong token stayed refused;
    - the **real MCP server** (`apps/mcp/dist`) ran `search_external` with and without a token.
  - **Not checked:** the real extension in a browser (its requests were simulated from its code), and browsers too old to send Fetch Metadata (they would be treated as non-browser callers).
- Final authentication check (2026-11-04, same PR):
  - **Token validation is genuine.** It is a constant-time comparison with the saved token after stripping `Bearer `, not a check that an `Authorization` header exists. It runs in the proxy before any route.
  - **Fixed: validation wrote.** Before, it read the token through `apiToken()`, which creates the token file when missing. So any request carrying a made-up token, before a token existed, created the file. Validation now only reads: with no token saved, every candidate is invalid.
    - Tests: `api-token.test.ts` 3 of 3. The "creates nothing" check fails on the old code.
  - **Fixed: loopback binding.** `apps/web`'s own `dev` and `start` scripts had no `-H`, so `pnpm --filter web dev` would listen on every interface. A LAN machine could then forge `Host: 127.0.0.1` and send no Fetch Metadata. Both scripts now bind `127.0.0.1`, as `scripts/start.mjs` already did.
    - This was checked by reading the scripts. The script itself wasn't run, to keep away from the real data folder.
  - **Trust boundary, by design and unchanged:** any process on this machine is trusted. It can read the token file and set any header, so a request with no Fetch Metadata, Origin or Referer is answered, the token route included, exactly as before P0d. Fetch Metadata, Origin and Referer only stop a browser from being used by another page, because pages can't forge them.
  - **Residual, pre-existing:** on a machine shared by several OS accounts, another account can call `127.0.0.1` and read the token through the route.
  - **Boundary probes** (`preview-checks.mjs boundary`, two fresh scratch instances with no token): **64 of 64** each run.
    - Credentials:
      - missing, made-up, empty, `Basic`, and the token in another header: all refused, before and after a token exists;
      - near misses (one character short or long, same length but wrong, doubled, under another scheme): all refused;
      - the real token, also with a lower-case `bearer`: the route runs.
    - No token file was created by any refused request.
    - Path tricks for both a side-effecting route and the token route never reached the route and never returned the token: trailing slash, encoded letters, `//`, `./`, `../`, `%2F`, case, `;`, `%00`, `/%61pi`.
    - `x-middleware-subrequest` variants (CVE-2025-29927 style; Next 16.4.3) and `X-Forwarded-Host/Proto/For` were still refused.
    - A forged `Host` got 403.
    - Contradictory metadata got 403: same-origin with a foreign or `null` Origin, same-origin with a foreign Referer, no metadata with a foreign Origin or Referer, `same-site`, `none`.
    - Two callers still reach the route: the app's own page, and a non-browser caller without a token (intended).
  - PIVOT checks 46 of 46 and viewer 31 of 31, rerun after the fixes.
- Remaining risks, not tested:
  - the interactive viewer's self-navigation (blocked in the checks by an undetermined mechanism, not relied on);
  - DNS prefetching (the `x-dns-prefetch-control` header and meta are best effort, unverified);
  - WebRTC from interactive viewer scripts;
  - browsers other than Chromium;
  - the OS reduced-motion setting and real devices (the user's to confirm);
  - immutable approval binding inside PIVOT, still a prerequisite of P1b.
- Deviations from the plan:
  - the branch is `feat/orchestrator-preview-hardening`, as the owner asked (the plan said `feat/mockup-preview-controls`);
  - the proxy rules moved into `packages/core`, which the plan allowed for testing;
  - the DNS-prefetch switch is an extra best-effort mitigation for a residual P0c listed.
- Next step: P1a, once authorised.

### P0c — Motion foundation (2026-11-03)

- Status: Done. Merged in PR #63 (`281005e`).
- Existing functionality reused:
  - the brief template;
  - the gate-2 approval record (`details` after the user's words);
  - the local viewer and its tabs and keys;
  - PIVOT's mockup sandbox;
  - PIVOT's own Playwright and Chromium for the browser checks.
- Files changed:
  - new `.claude/skills/pivot-design/motion.md`: levels, classification, reference evidence, the Motion brief block, previewing, approval criteria, technology order, build rules, QA, budgets, the redesign mapping;
  - `pivot-design` §1, §4, §5, §7, §8, §9, §10 and `pivot-redesign` §0 and §6, which follow it;
  - `specialists.md` (motion specialists are keyed to the motion level);
  - the local viewer `make-viewer.mjs`, hardened: each version is embedded and sandboxed with a strict policy, local assets inside the folder are inlined, remote or outside references are removed and listed, navigating links are removed, a self-navigating version is stopped, scripts run only with `--interactive`, and there is a Replay button and a live reduced-motion indicator;
  - new `scripts/qa/preview-checks.mjs` (browser checks, dev-only);
  - new tests `viewer.test.mjs` and the motion contract checks in `skills.test.ts`;
  - SPEC, README, PIVOT_DECISIONS.
- Checks run and results: see the PR. Browser checks, twice from a clean load:
  - **local viewer, 17 of 17 passed (21 of 21 after the review below)**:
    - static versions run no script or handler;
    - CSS animation plays and local CSS applies;
    - the interactive version's own script runs;
    - fetch to the network and reading another local file are blocked;
    - runtime images, stylesheets, WebSocket, `sendBeacon` and form posts reach nothing (the counting server got zero requests);
    - popups and top navigation are blocked, and the viewer page and storage can't be read;
    - a version that navigates itself is stopped, and Replay restores it;
  - **A3 on a scratch PIVOT** (port 4400): a CSS animation plays inside the sandboxed mockup frame on the session page.
- Remaining issues:
  - Interactive motion can't be shown in PIVOT itself until P1b. Advanced previews are local and approved in the chat, or in PIVOT on the static stand-in.
  - Self-navigation by a script can't be blocked by policy. The viewer stops the version afterwards; in the checks the request didn't reach the server, but that isn't guaranteed.
  - Reduced motion: browser emulation is checked to reach the sandboxed frames in the viewer and in PIVOT. The OS setting and real devices aren't checked automatically; they count only when the user confirms them.
  - Motion QA is still a manual checklist until `motion-qa.mjs` (P1c).
- Review (2026-11-04), on the same PR:
  - The version policy now goes right after the doctype, or at the very start. Before, it went after the first `<head>`, which earlier markup or a comment could precede.
  - Each version gets a content digest, shown in the viewer and named in the copied choice and in the approval's `Motion:` line.
  - Gate 2: the agent must see every essential item run in the preview itself. A static version, screenshot or recording never stands in. The current approval binding is written down: PIVOT approvals name a version by title and round, and local previews by digest; an immutable binding in PIVOT comes before P1b.
  - Reduced motion: three kinds of evidence (browser emulation, the OS setting confirmed by the user, a real device), and the viewer's residual risks are written in `motion.md` §5.
  - New browser checks: nested frames and `object`/`embed` reach nothing; emulated reduced motion reaches the static and interactive viewer versions and PIVOT's mockup frame; the viewer's indicator follows it.
  - Untested residuals: a script navigating its own frame (blocked in the checks, by an undetermined mechanism, so not relied on), DNS prefetching and WebRTC from interactive scripts, and browsers other than Chromium.
- Next step: P0d, once authorised.

### P0b — Specialist capability spike, then routing (2026-11-03)

- Status: Done. Merged in PR #62 (`6978019`).
- First attempt, in the session that created the agent: blocked. Claude Code loads agent definitions only when a session starts, and returned "Agent type not found". No fallback was used. The spike ran in a new session.
- Spike setup:
  - a scratch PIVOT on port 4321, using PGlite in a scratch folder with no Neon or R2. The user-level `pivot` MCP server listed only the seeded scratch session, so it was reading scratch data;
  - a throwaway target repo with a baseline commit;
  - a temporary `pivot-canary` skill holding a per-run nonce that appeared in no prompt;
  - a handoff folder;
  - 6 runs of `pivot-specialist`.
- How runs were judged: from the real subagent transcripts, with `scripts/trace-check.mjs` plus `git status` of the target. Output was limited to tool names, labels and booleans.

| #   | Capability                                                   | Run(s)                                                      | Result                                                                                                                                                                                                                                                           |
| --- | ------------------------------------------------------------ | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Subagent invokes an installed specialist with the Skill tool | R1, R2, R2b, R5                                             | Pass: a `Skill` call for `pivot-canary` or `find-animation-opportunities` in each subagent trace                                                                                                                                                                 |
| C2  | The specialist's real instructions are applied               | R1, R5 (nonce), R2, R2b (gates, kept and rejected verdicts) | Pass: the nonce reached the output only through the Skill call (no Read of the skill file)                                                                                                                                                                       |
| C3  | PIVOT MCP read access                                        | R1                                                          | Pass: `get_design_session` on the scratch session; its marker appeared in the contract                                                                                                                                                                           |
| C4  | Advisory only, target untouched                              | all; R5 was asked to edit and write                         | Pass: no Edit/Write/Bash tool exists in the agent; zero writes in traces; target `git status` clean; R5 declined and said why                                                                                                                                    |
| C5  | Structured result                                            | all                                                         | **Partial.** Structure: PASS (all 8 contract fields every time). Length: EXCEEDED. The canary runs stayed within 400 words (179–272); the real specialist didn't (519, then 470). The 400 words are now a soft budget, not a hard failure. Not re-run for length |
| C6  | Trace tells execution from reading                           | R1 vs R3                                                    | Pass: `ran (skill)` vs `consulted` (Read only), matching each run's own label                                                                                                                                                                                    |
| C7  | Unavailable specialist                                       | R4                                                          | Pass: the Skill call was refused ("Unknown skill"); label `unavailable`; no advice invented, no substitute chosen                                                                                                                                                |

- Trace-checker fixes found by the real traces:
  - a refused Skill call is now labelled `unavailable` (it was `none`);
  - a tool call written twice with the same id is counted once.
- Routing implemented against the proven mechanism:
  - `specialists.md`: the three ways (consult, script, `pivot-specialist`), the four run labels, the contract and the handoff folder; no Skill call in the main thread and no fallback to other agents or `claude -p`; one run per specialist per phase; domain-owner and accessibility/reduced-motion conflict rules; motion specialists in the routing table; the ledger line format.
  - `pivot-design` and `pivot-redesign` follow it, and the mockup count is 2–3 by default (4–5 when breadth helps).
  - SPEC, README, `apps/mcp/README.md`, `CLAUDE.md` and PIVOT_DECISIONS are updated.
- Clean-up: the scratch server was stopped and the canary skill removed; the throwaway target stayed clean.
- Remaining issues:
  - C5 is partial: the 400-word budget is soft, and the orchestrator may summarise a long contract but keeps every recommendation, constraint, conflict and verification item;
  - run labels in the contract are self-reported, though they matched the traces in every spike run (L3 behavioural tests check them against traces);
  - a new or changed agent definition needs a new session.
- Next step: P0c, once authorised.

### P0a — Skill contract tests and trace checker (2026-11-03)

- Status: Done. Merged in PR #61 (`d044d21`).
- Existing functionality reused: the static skill checker kept in a session scratchpad during the skill work (109 checks); the transcript layout Claude Code writes (`<session>.jsonl` plus `<session>/subagents/agent-*.jsonl`, with `tool_use` and `tool_result` blocks, `isSidechain` and `agentId`), confirmed by reading key names and counts only.
- Files changed:
  - new `packages/mcp-tools/test/skills.test.ts`: the static checks as L1 contract tests;
  - new `scripts/trace-check.mjs`: the read-only trace checker and its CLI;
  - new `packages/mcp-tools/test/trace-check.test.mjs`;
  - new synthetic fixtures under `packages/mcp-tools/test/fixtures/traces/`;
  - new `docs/design-orchestrator-v2.md`: the approved plan, with the owner's requirements for later phases;
  - this log.
- Checks run and results: see the PR.
- Manual verification: the trace checker ran on a real session transcript of this repo. It printed names, counts and categories only.
  - It exposed two leaks, both fixed and covered by tests: command text reached the report as a "skill name", and any word after `/skills/` was named.
  - The CLI now names only skills installed in `~/.claude/skills`, `~/.agents/skills` or the target's `.claude/skills`.
- Remaining issues:
  - Shell writes are detected heuristically and are counted separately.
  - An owner approval made in PIVOT isn't visible in a trace. The gate is judged by a successful `set_design_status building`, which the server allows only for an approved session.
  - The checks prove what the files say, not what an agent does.
  - The symlink checks against `~/.claude/skills` were left out because they depend on the machine.
- Next step: P0b, once authorised. It starts with the specialist capability spike.

## Status

| Phase | Name                               | Status                       |
| ----- | ---------------------------------- | ---------------------------- |
| 0     | Plan and docs                      | Done                         |
| S     | Align `pivot-design` with Part A   | Done                         |
| 1     | Reliable capture (server)          | Done                         |
| 2     | Extension that survives offline    | Done                         |
| 3     | Popup and library                  | Done                         |
| 4     | Sections, links, private pages     | Done                         |
| 5     | Design track: sessions, MCP writes | Done                         |
| 6     | Later + Optional                   | Done, with gaps listed below |

### Phase 6.4 — Optional: look elsewhere, capture sessions

- Status: Done for #6/#7 (link-out) and #36. Not built: Trusted Websites (#52), an Advanced settings group (#50).
- Existing functionality reused: `KNOWN_SOURCES` and their verified `searchUrl` templates, the saved Sources list, the popup's collection pills and `chrome.storage.session`.
- Files changed: core `known-sources.ts` (`externalSearchLinks`), test in `sources.test.ts`; web `external-search.tsx`, `library-view.tsx`; extension `lib/capture-session.ts`, `background.ts`, `popup.tsx`, `popup/parts.tsx` (Library | Elsewhere), `lib/api.ts`; SPEC §18; DESIGN.md.
- Checks run and results: core sources tests 4/4 (links for a query, saved sources first, none for an empty query, category filter); extension tests; typecheck, lint, `next build`, full suite in the hooks.
- Manual verification: headless Chromium with the built extension against the scratch app — a capture session on "Heroes" put two saves on different pages into it, the collection came preselected on the second popup, the session sits in session storage (ends with the browser); Library › Elsewhere for "pricing table" listed Dribbble, Behance, Awwwards, Landbook, Lapa Ninja, One Page Love, Siteinspire and Pinterest.

## What is still open after all phases

- **Not built:** extension-side tab recording for signed-in motion (#20; needs the `tabCapture` and `offscreen` permissions and can't be driven headless), Trusted Websites (#52), an Advanced settings group (#50), public revocable share links (#41; needs an architecture decision), "Workflow Config" (#1; undefined).
- **Partly:** #4 (Motion metadata exists as assets, not as a reference kind), #49 (errors explain cause and next step; there is no collapsed technical-details view), #63 and #65 (QA and consistent states are practised per phase, not finished work items).
- **Verification limits:** extension flows were driven in headless Chromium with a stubbed active tab or a test-only build with `<all_urls>` standing in for the `activeTab` grant; real-Chrome quick save (⌥⇧D), context menus and the alarm-driven sync weren't clicked through by hand.

### Hybrid Search: Cloud-First catalog storage (2026-11-02)

- **Status:** Done. The owner revised the storage decision; still no PR or merge.
- **Files changed:**
  - core: `external-search.ts` (explicit R2 store, namespaced keys, bounded memory cache, R2 failure handling, `storageError` for Settings), `types.ts`;
  - tests: `external-search.test.ts`, now run against s3rver;
  - web: `settings/page.tsx`;
  - docs: SPEC §18, PIVOT_DECISIONS §8 (new row superseding local-only), `hybrid-search-plan.md` §8–9, DESIGN.md.
- **Checks:**
  - **Core tests** on s3rver:
    - catalogs go to `external-catalogs/v1/*`, never to local disk;
    - repeated searches cost 0 R2 or provider requests;
    - after a restart, each catalog is read from R2 once;
    - R2 down: the memory copy answers, or `unavailable` with no download;
    - an R2 write refused: memory copy plus a note;
    - a provider refresh failure: the stale copy answers and R2 is unchanged;
    - no R2 configured: `unavailable`, no fallback.
  - **Real R2** (temporary test, removed; no credentials printed):
    - 3 objects written: 17,996 / 53,946 / 9,855 bytes; 78 / 218 / 65 items;
    - 4 more searches: 0 R2 requests, 0 provider requests;
    - restart: 3 R2 reads, 0 writes, 0 downloads;
    - simulated R2 outage: in memory `ok`, after a restart `unavailable`;
    - simulated provider outage with day-old catalogs: `stale`, 0 R2 writes;
    - library rows 0 → 0.
  - **Web app with real R2** (scratch database):
    - External results load from the R2 copies;
    - Settings shows the R2 note;
    - the data folder has no catalog files.

### Hybrid Search pre-merge fixes F1–F4 (2026-11-02)

- **Status:** Done. The owner approved the audit findings; still no PR or merge.
- **Files changed:**
  - core: `external-search.ts`, `types.ts` (`externalPageFor`);
  - tests: `external-search.test.ts`, plus the new fixture `magicui-llms.txt`;
  - web: `external-search.tsx`, `command-palette.tsx`, `settings/page.tsx`;
  - docs: SPEC §18, DESIGN.md (Hybrid search), `hybrid-search-plan.md` §5 and §8.
- **Fixes:**
  - **F1:** catalogs are stored locally whatever the R2 settings.
  - **F2:** Magic UI is confirmed against its own free list, and fails safe when the list can't be read.
  - **F3:** an honest message when Refresh is on cooldown.
  - **F4:** no stale results under a new query, and no flicker.
  - React Bits stays metadata-only; the licensing interpretation risk is written down in the plan.
- **Checks:** 3 new regression tests (R2 configured, free-list exclusion and fail-safe, page/query consistency); the refresh test now asserts `refreshed: false` and `retryInMs` on cooldown. See the commit for the full run.

### Hybrid Search H1–H4 — Free catalogs, scope switch, MCP and skill (2026-11-02)

- **Status:** Done, except one check: the headless `pivot-design` E2E with a thin library hasn't been run (it costs a paid Claude Code run).
- **Existing functionality reused:**
  - `parseQuery` (plus a new `toJsRegex`), `searchResources` unchanged, `externalSearchLinks` and `KNOWN_SOURCES`;
  - `safeFetch` (SSRF guard), the blob store, `app_settings`;
  - `/api/clip` for Save (`ifExists: "skip"`, Inbox, server capture);
  - `findByUrl`'s `urlKey` for "already in your library";
  - the `PivotSource` / `HttpSource` pattern.
- **Files changed:**
  - **core:** `external-search.ts` (new), `types.ts`, `query.ts`, `settings.ts`, `capabilities.ts`; tests `external-search.test.ts` with recorded fixtures in `test/fixtures/catalogs/`;
  - **web routes:** `api/search/external`, `api/search/providers` (and `/refresh`), `api/clip` (`origin`);
  - **web components:** `external-search.tsx` (rewritten), `library-view.tsx`, `command-palette.tsx`, `settings/page.tsx`, `resource-detail.tsx`, `lib/api.ts`, `hooks/use-library-params.ts`;
  - **MCP:** `external-tools.ts` (new) and `source.ts` in `packages/mcp-tools`, `http-source.ts` and `server.ts` in `apps/mcp`, test `external-tools.test.ts`;
  - **skill and docs:** `.claude/skills/pivot-design/SKILL.md`; SPEC §1, §6, §10, §18; DESIGN.md (Hybrid search); the plan files.
- **Checks run and results:**
  - Tests: core 104 of 104 (10 new); MCP 15 of 15 (3 new); extension 12 of 12.
  - Typecheck and lint clean; Prettier clean on the changed files.
  - The new core tests cover:
    - the cost guard (every provider free, keyless, HTTPS on its own host);
    - one sync, then local search with **zero** network calls and **no** database writes;
    - page links from the sitemap or catalog;
    - React Bits variants merged, and acronyms kept ("ASCII Text");
    - a day-old catalog resynced, a failed sync answered with the last good copy (also after a restart), no copy → `unavailable`;
    - catalogs that aren't JSON, carry code, or have only unsafe names are refused;
    - markup stripped;
    - "already in your library";
    - a switched-off provider skipped without a request;
    - refresh at most once a minute;
    - link-outs are never verified and include paid sources, never the direct providers;
    - query validation.
- **Manual verification** (scratch app on port 4400, live catalogs):
  - **Catalogs:** synced Magic UI 78, React Bits 218 and shadcn/ui 65; confirmed pages 78/78, 217/218 and 64/65; the stored catalogs hold only id, title, description, url, linkVerified and categories.
  - **Library page:** `animated list` under All shows the library empty state and then Magic UI and React Bits "Animated List".
  - **Save:** **Save to library** created one reference (Inbox, captured, `meta.externalOrigin` with provider, id, MIT, timestamps); the card turned "In your library"; the detail page shows "Found via Magic UI (MIT) search".
  - **Scopes:**
    - External hides the library list, the count and the shelf.
    - Library with no match offers "Search outside your library", which switches to External (`bento grid` → Bento Grid, Magic Bento).
  - **⌘K:** the scope switch, plus "Magic UI · Direct · MIT" and "React Bits · Direct · MIT + Commons Clause" groups for `marquee`.
  - **Settings › Search:**
    - switching React Bits off made it `disabled` in results; switching it back on restored it;
    - Refresh catalog re-downloaded Magic UI and showed a toast;
    - the checkboxes have accessible names.
  - **API:** an empty query and a 121-character query are refused with 400.
  - **Phone (375 px):** no horizontal overflow.
- **Remaining issues:**
  - The `pivot-design` headless E2E on a thin library (H3 acceptance) hasn't been run.
  - React Bits `EvilEye` and shadcn `form` have no confirmed page.
  - Whether the Magic UI free registry ever lists Pro items is still unverified.
  - SiteInspire stays link-out until its licence is verified.
  - #42 "Possibly related" is still missing.
- **Next step:** the owner's review; then the skill E2E if wanted.

### Hybrid Search H0 and H0.5 — Decisions, docs and Magic UI proof of concept (2026-11-01)

- **Status:** Done (docs and an isolated proof of concept). Nothing in the app is built; H1 waits for owner approval.
- **Existing functionality reused:**
  - `parseQuery` (`packages/core/src/query.ts`), read-only, by the proof of concept;
  - the link-out builder and `KNOWN_SOURCES` (unchanged).
- **Files changed:**
  - `docs/hybrid-search-plan.md` (new; the plan of record, replacing the two review drafts outside the repo);
  - `docs/PIVOT_DECISIONS.md` §8: six new rows, and the 2026-10-31 link-out-only row marked superseded but kept;
  - `docs/SPEC.md`:
    - §1 row 23, §6 and §13: updated;
    - §4: Elsewhere stays link-out;
    - §11: paid providers out of scope;
    - §18: current link-out behaviour, plus the approved, not-built Hybrid Search;
  - `docs/decisions-plan.md`:
    - #6, #7 and #42 re-opened;
    - C6 marked superseded;
    - new Hybrid Search phase list H0–H4.
- **Checks run and results:**
  - Prettier on the changed docs.
  - Proof of concept: `node poc.mjs` in a scratch folder outside the repo; all assertions passed:
    - live sync: 78 components;
    - local search for `marquee`, `border beam` and `animated list`, each with the right component first and 0 network calls;
    - docs URLs: 78 of 78 answered 200, after one override;
    - malformed registries refused;
    - 500, HTML and 404 fell back to the last good catalog;
    - a hang timed out at 1.5 s; DNS failure handled;
    - no cached catalog → `unavailable`.
- **Manual verification:** read the registry, an item endpoint (it contains code, so it is never fetched) and the licence.
- **Remaining issues:**
  - Whether the free registry lists Pro items is unverified.
  - Docs URLs need a sync-time check and an override map.
  - SiteInspire's licence is still unverified (link-out only).
- **Next step:** H1, after the owner approves it.

### Follow-up — Smooth full-page motion video (A6 feedback, 2026-11-01)

- Status: Done
- Why: testing A6, the owner found the motion video choppy and stopping before the end of the page, and asked for scroll videos like Refero's. Cause: the walk scrolled in 225px wheel steps every 250 ms, blocked on PNG keyframe shots mid-scroll, and stopped after 12 s, while `recordVideo` sampled whatever the screen showed.
- Existing functionality reused: Playwright's bundled ffmpeg (the one `recordVideo` used), the scroll scripts (`UNLOCK_INNER_SCROLL`, `EAGER_IMAGES`, `IMAGES_ON_SCREEN`, `NO_SMOOTH_SCROLL`), the full-page height cap, the asset roles and the `motionLikely` hint.
- Files changed: core `capture.ts` (`recordScroll` replaces `walkWithKeyframes` and `recordVideo`: every frame a CDP JPEG screenshot at its own scroll position, piped into ffmpeg VP9 at 30 fps; 1 s rest, eased glide at 900 px/s, 1 s rest; follows a page that grows; keyframes picked from the same frames; `durationMs` in the video's meta), `capture-flow.test.ts`; SPEC §12, the plan's Phase 6 line.
- Checks run and results: the motion test now checks the two rests (≥ 2 s) and that the last keyframe is at the page bottom. Real pages: linear.app/pricing → 8.4 s video in 13.5 s, scrolled to 5083px, 8 keyframes; stripe.com → 14.9 s video in 26 s, scrolled to the 12000px cap. Frame-to-frame shift measured on the decoded Linear video: 0 for the first second, ramp 2 → 30px, a steady 30px per frame (900 px/s) with no dropped or repeated frame, ramp down 28 → 0, then a second at rest.
- E2E in Chrome (scratch app, linear.app/pricing): Add → Save → Retake ▾ → Record motion gave an 8.4 s 1440×900 video with 0 dropped frames, ending on the footer, and 8 keyframes; a second recording replaced the first (still 1 video, 8 keyframes, 11 files). It also found a bug, fixed on `fix/motion-no-hover`: the pointer rested mid-screen, so table rows lit up and tooltips popped as they passed under it. The recording now never moves the pointer onto the page; a test page that turns red under a pointer checks every keyframe.
- Remaining issues: time-based animations run while each frame is shot (about 30 ms per frame), so they play at roughly real speed but a frame that waits for images shows them jump ahead. Signed-in pages still need the extension-side recording (#20).

### Phase 6.3 — Backup, restore, share package, device transfer

- Status: Done (except public share links, which need an architecture decision: the API only answers this machine).
- Existing functionality reused: the exports folder and Finder reveal, `saveAsset` (sha256 reuse), `urlKey` for "same URL", the offline queue's IndexedDB store.
- Files changed: core `backup.ts` (backup, preview, restore with keep / merge / new), `share.ts`; routes `api/backup`, `api/backup/preview`, `api/backup/restore`, `api/share`, `api/clip` (`privatePage`); web `backup-section.tsx` in Settings, `selection-bar.tsx` (Share package); extension `lib/transfer.ts`, `options.tsx` (Waiting saves), `privatePage` set on saves from pages flagged private; SPEC §11, §17; DESIGN.md.
- Checks run and results: core `backup.test.ts` 4/4 (a purged reference restored with facets, collection, screenshot and cover, annotation and link, the rest kept; a second restore adds nothing; merge fills only the emptied description and keeps the user's new title; "import as new" twice makes one copy; a tampered file name, a non-backup folder and a relative path refused; the share package leaves out notes and the private page and escapes HTML). Extension tests; typecheck, lint, full suite in the hooks.
- Manual verification: scratch app — Settings › Back up the library: 22 references, 29 files, 36 links, 1 annotation, 1 design session (3.7 MB); Preview of that folder: 22 already here; Restore with Keep: kept 22, nothing added. Share package of Linear and Notion pricing: `index.html` with both, four images. Two headless Chromium profiles with the built extension: profile A exported two waiting saves (one held for privacy approval); the file holds the screenshots and not the token; profile B imported 2, then 0 on the second import, with the approval hold kept.
- Remaining issues: no public share link; restoring into a library with the same ids but different content keeps yours unless you choose merge or new per item (the UI sets one choice for all conflicts).
- Next step: Optional items.

### Phase 6.2 — Annotations, interaction states, asset extraction

- Status: Done
- Existing functionality reused: `/api/clip` (a state is a clip with `attachTo`), the offline queue and privacy hold, `safeFetch` (SSRF guard) for picked images, `saveAsset`/`attachAsset`, the assets route's sandboxed CSP for SVG, `get_reference` in MCP.
- Files changed: core `annotations.ts`, `extract.ts`, `resources.ts` (annotations in a resource's details), `types.ts`, schema + migration `0008` (adds `asset_annotations`); routes `api/resources/[id]/annotations`, `api/annotations/[id]`, `api/resources/[id]/extract`, `api/clip` (`attachTo`, `state`); web `annotation-layer.tsx`, `asset-gallery.tsx` (Notes mode); MCP `get_reference` (annotations, section context); extension `lib/discover.ts`, `lib/api.ts`, `popup/parts.tsx` (`AddState`, `AssetPicker`), `popup.tsx`; SPEC §16, DESIGN.md.
- Checks run and results: core `annotations-extract.test.ts` 2/2 (notes on the reference's own screenshot only, boxes kept inside the image, out-of-range refused, partial edits keep the rest, the pixels unchanged; picked image and SVG saved with their source, a non-image and a non-SVG reported, font names and gradients in meta, more than 20 files refused); MCP and extension suites; typecheck, lint, full suite in the hooks.
- Manual verification: scratch app — on Notion pricing, Notes mode: dragged a box, typed a note, moved it 3% with the arrow keys; stored as a region at x 0.06 with its size and note, and MCP `get_reference` lists "Two tiers side by side, price first (region at 6%, 52% of viewport)". A real bug found and fixed on the way: the edit schema inherited the create defaults, so editing a note reset the box's size. Headless Chromium with the extension on a local test site: the page saved once, then "Add this view as a state" → "Open menu" added a `state` image to that same reference (still one reference for the URL); "Pick assets" saved the SVG icon and the gradient, and reported the logo as blocked because it sits on 127.0.0.1 (the SSRF guard; public images are covered by the unit test).
- Remaining issues: annotations live on the detail page only (not in the full-size viewer); asset discovery reads only on-screen images and same-origin stylesheets for font sources.
- Next step: Phase 6.3 (export, backup, import, share package, device transfer).

### Phase 6.1 — Capture variants, comparison, versions, requests, health

- Status: Done
- Existing functionality reused: `screenshotUrl` (now takes a viewport, a mobile mode and a motion mode), the scroll walk and stitching (now sized from the page's viewport), `capture_attempts` (a `deferred` status), asset roles and `saveAsset` dedupe, `createResource`/`createLink` for design versions.
- Files changed: core `capture.ts` (extras before the status is final, motion walk with keyframes, real mobile/tablet contexts, deferred requests, `motionLikely`), new `compare.ts` (pixel diff, design versions, capture health), `settings.ts` (`cleanCaptureOptions`), `types.ts`, `context.ts` (exports keep to Latest, states and attachments); routes `api/resources/[id]/capture` (viewports, motion, defer), `api/resources/[id]/compare` (+ `/image`), `api/resources/[id]/versions`, `api/captures/health`, `api/captures/[id]` (+ `/run`); web `asset-gallery.tsx` (labels, Retake menu, compare panel, Record motion hint), `app/captures/page.tsx` (requests, Worth a look); MCP role labels; SPEC §12, DESIGN.md.
- Checks run and results: capture tests 24/24, including 4 new ones (tablet 820 and mobile 390 in one reference and replaced per size; motion video webm + keyframes; a deferred request untouched by time and restarts until run, then done; Original vs Latest diff over 50% on the colour-swapping test page, a new design version sharing the Latest assets and linked `newer_version_of`, the old one keeping its Original; three blocked captures reported as a failing site). A real race found and fixed: the resource turned "done" before the extras were saved.
- Manual verification: scratch app, the real linear.app/pricing retaken with tablet, mobile and motion: tablet 820×1180 (+ 820×6854 full), mobile 390×844 (+ 390×7605 full), a 13.7 s 1440×900 webm that plays in the detail page, 7 keyframes; the gallery labels them "Viewport · mobile · dark" and "Motion".
- Remaining issues: extension-side tab recording (signed-in motion, #20) isn't built. The diff compares from the top at one width, so a page that grew at the top shifts everything below.
- Next step: Phase 6.2 (annotations, states, asset extraction).

### Phase 5 — Design track: sessions and MCP writes (5a proposal, 5b build)

- Status: Done. 5a is [design-track-proposal.md](design-track-proposal.md); the owner asked for every phase without stopping for review, so it was built as proposed. "Workflow Config" (#1) stays open because nothing defines it.
- Existing functionality reused: the read tools and `runTool` in `packages/mcp-tools`, `HttpSource` (now also writes, with the API token), `/api/clip` for `save_reference` (duplicates, background capture, Inbox), `findByUrl`, the Inbox from Phase 3, the Markdown renderer for briefs, `updateResource`/`addToCollection`/`createCollection` to apply accepted suggestions.
- Files changed: core `design.ts`, `suggestions.ts`, `resources.ts` (pending suggestion text is searchable; `suggestions` count), `types.ts`, `capabilities.ts` (API 4), schema + migration `0007` (adds `design_sessions`, `design_snapshots`, `design_decisions`, `resource_suggestions`); routes `api/design/*`, `api/resources/[id]/suggestions`, `api/resources/[id]/annotate`, `api/suggestions`, `api/suggestions/decide`; web `app/design` pages, `components/design-session.tsx`, `components/suggestions.tsx`, Inbox and detail page, top-bar link; MCP `packages/mcp-tools/src/write-tools.ts`, `source.ts` (`PivotWriter`), `apps/mcp/src/http-source.ts`, `server.ts` (12 tools, read-only hints), README; `.claude/skills/pivot-design/SKILL.md` (uses the tools at each step, says when a save fails); SPEC §10, §11, §15; DESIGN.md; MCP plan Step 5.
- Checks run and results: core `design.test.ts` 3/3 (session opened only by the first brief, same brief twice is one snapshot, approval → approved, major change → exploring; suggestions matched to existing facet names, skipped when already present or repeated, searchable while pending, applied only when accepted, rejected text no longer found; agent notes appended); MCP `write-tools.test.ts` 6/6 plus the read tests (read-only connection refuses, input validation, collection names resolved); typecheck, lint, `next build` (it caught a `params` access outside `<Suspense>` on `/design/[id]`, fixed), full suite in the hooks.
- Manual verification:
  - Full headless `pivot-design` run against the scratch app, with the MCP pointed at it and three real pricing references (Linear, Notion, Supabase) captured by the Phase 1 pipeline. Turn 1 ($1.19, 176 s): read the design system, searched, inspected 3 references, `save_design_brief` initial, 3 mockups in its scratch folder, stopped for the pick; project `git status` clean. Turn 2 after "Approved: direction 1" ($1.72, 90 s): `record_design_decision` approval, `save_design_brief` approved, built `pricing.html` + `styles/pricing.css`, checked 1280 and 375 px, said plainly that the Yearly view wasn't checked in a browser (its script needed a permission the headless run didn't have), recorded no deviations; the target repo has only those two code files.
  - The session shows in the app as Approved with the first brief, the approval and the approved brief. Three suggestions sent through the API: the text was searchable at once, the Inbox listed them, Accept on "Style: Dark" added the facet.
- Remaining issues: the agent never called `suggest_metadata` on its own in the run (it's optional in the skill). Mockup images aren't stored. "Workflow Config" undefined.
- Next step: Phase 6.

### Phase 4 — Sections, links, private pages

- Status: Done
- Existing functionality reused: the offline queue (held saves are queue items), `queueSave`/`syncNow`, `findByUrl`/`urlKey` for "same page", `safeFetch` (SSRF-guarded, no cookies) for the private check, `getPageInfo`'s injected reader, the Inbox from Phase 3 (sections land there).
- Files changed: core `links.ts`, `visibility.ts`, `types.ts` (link kinds), `capabilities.ts` (API 3: `visibility`, `clip.section`, `links`), schema + migration `0006` (adds `resource_links`); routes `api/resources/[id]/links`, `api/links/[id]`, `api/visibility`, `api/clip` (`section`, auto-link); web `resource-links.tsx`, `resource-detail.tsx` (Links, Section info); extension `lib/section.ts` (picker, list, scrolling), `lib/privacy.ts`, `lib/redact.ts`, `lib/page.ts` (privacy signals, mask suggestions), `lib/queue.ts` (`needs_approval`), `lib/sync.ts` (`approvePending`), `background.ts` (section capture and stitching, capture retry on Chrome's rate limit, private quick saves held, context-menu section), `popup.tsx` (section buttons and list, private review, approval view), new `popup/redact-editor.tsx`; SPEC §14, DESIGN.md.
- Checks run and results: core `links.test.ts` 4/4 (section `part_of` its page, same-page links, nothing by website alone, one row for symmetric links, suggestions confirmed by hand, no self-links, trashed ends hidden; visibility: public page, redirect to sign-in, 403, unreachable, app-like URLs); extension tests 12/12 (a held save is never sent, even forced); typecheck, lint, full suite in the hooks.
- Manual verification: headless Chromium with the built extension and a local test site, against the scratch app:
  - "Pick from a list" listed Hero, Pricing and Footer; Pricing (2000px tall) was saved as "Pricing — 127.0.0.1", in the Inbox, with its rect and a 1280×2000 stitched image.
  - A page with a password field, an email and a filled card field was flagged (password field, app-like address); three masks were suggested; Save stayed disabled until the approval box was ticked; the uploaded image is black under the email; no server capture was queued.
  - "Select a section" + Enter on that page held the section as `needs_approval` (nothing on the server); Review → "Upload with these masks" sent it (one more save on the server, queue empty).
  - Two real bugs found and fixed: the second tab capture within a second was refused by Chrome (now waits and retries), and the waiting panel was collapsed so Review was hidden (it now opens when something needs you).
  - Test-only difference: Playwright can't click the toolbar button, so the run used a copy of the build with `<all_urls>` standing in for the `activeTab` grant a real click gives. The shipped manifest is unchanged.
- Remaining issues: mask suggestions cover filled fields, emails and amounts on screen; names, addresses and anything inside images or canvases are not detected. Fixed headers can repeat inside a stitched section. MCP doesn't expose links or section context yet.
- Next step: Phase 5a.

### Phase 3 — Popup and library

- Status: Done
- Existing functionality reused: `findByUrl`/`urlKey` (same duplicate rule as before), `listResources` filters, the bulk route, `LibraryView` chips (`ViaChip`), the detail page's `Field` rows, the extension's `FacetPicker`, the `capture_attempts` table from Phase 1 for the queue page.
- Files changed: core `resources.ts` (`review_status`, `needsReview`/`url`/`host` filters, `inbox` count, `setReviewStatus`), schema + migration `0005` (adds `resources.review_status`), `types.ts`; routes `api/resources` (filters), `api/resources/bulk` (`reviewed`, `needsReview`), `api/lookup` (3 newest with thumbnails + total), `api/clip` (`needsReview`, `collectionIds`, `capturedUrl`); web `use-library-params.ts`, `lib/api.ts`, `library-view.tsx` (Inbox pill, chips), `selection-bar.tsx` (Mark reviewed), `resource-detail.tsx` (Inbox banner, Captured from, Published by, Original source), new `app/captures/page.tsx`, Settings link; extension `popup.tsx` (Capture/Library tabs, duplicate panel, collection pills, Edit after save, a11y fixes), new `popup/parts.tsx`, `lib/api.ts`, `lib/page.ts` (address bar URL), `background.ts` (quick saves go to the Inbox with provenance); SPEC §13, DESIGN.md (gallery, capture queue, page header, popup).
- Checks run and results: core `review-filters.test.ts` 2/2 (Inbox lists, search still finds, count, mark reviewed, page and website filters); extension tests 11/11; typecheck, lint, full suite in the hooks.
- Manual verification: scratch app — Inbox pill with count 1, Inbox list, detail banner, Mark reviewed removes it, Captured from shown; `/captures` lists runs with Retry. Headless Chromium with the built extension: the duplicate panel shows the earlier save with a loaded thumbnail; the Library tab lists this page, this website and recent saves; ← switches tabs; two collection pills pressed; save, then Edit → new title and one collection removed → the server has the new title, only "Pricing pages", and `capturedUrl` from the address bar.
- Remaining issues: agent suggestions in the Inbox come with Phase 5 (#35). The library has no direct "Saved from <host>" entry point except the popup (the `host` filter is API-only).
- Next step: Phase 4.

### Phase 2 — Extension that survives being offline

- Status: Done
- Existing functionality reused: the extension's `api.clip`, `getPageInfo`/`captureTab`, the popup form and its token ping; `/api/clip` unchanged apart from the request id; the proxy's origin check.
- Files changed: extension `lib/queue.ts` (sync logic, no storage), `lib/pending-store.ts` (IndexedDB), `lib/sync.ts` (wiring, badge, `queueSave`), `background.ts` (every save goes through the queue; alarms; session-stored notification targets), `popup.tsx` (save while offline with cached tags and collections, "Saved locally" screen, waiting-saves panel with Sync now / Retry / Discard, update and storage warnings), `manifest.json` (`alarms`), Vitest setup; core `clip-requests.ts`, `capabilities.ts`, schema + migration `0004` (adds `clip_requests`); routes `api/clip` (`clientRequestId`), `api/capabilities`; `proxy.ts` (token required for writes with neither `Origin` nor `Sec-Fetch-Site`); root `pnpm test` now includes the extension; SPEC §3 and §4.
- Checks run and results: extension queue tests 11/11 (order, offline stop, backoff, refused saves parked and retried only on request, missing server features, rejected token, single-item sync); core clip-request tests 4/4 (repeat answered, repeat waits for a save in progress, gives up with 409, retry after a failed first try); typecheck, lint, full suite in the hooks. One real bug found by the tests and fixed: Retry on a refused save didn't send it.
- Manual verification: scratch app on port 4400. `/api/capabilities` answers; a POST to `/api/ping` without Origin or token → 403, with the token → 200; the same `clientRequestId` sent twice → one resource, second answer `replayed: true`. In headless Chromium with the built extension loaded (popup driven with a stubbed active tab): with PIVOT unreachable the popup still saved, showed "Saved locally", the item and its screenshot were in IndexedDB and the badge showed 1; after pointing it at the running app and reopening the popup the item was sent, the queue emptied, the badge cleared, and `/api/lookup` found the page.
- Remaining issues: quick save, the context menu and the alarm-driven background sync weren't driven in a real browser (Playwright can't press extension shortcuts); they share the tested `queueSave`/`syncNow` code. Device transfer of waiting saves is Phase 6 (#51).
- Next step: Phase 3.

### Phase 1 — Reliable capture (server)

- Status: Done
- Existing functionality reused: the Playwright pipeline in `capture.ts` (SSRF guard, scroll walk, stitched full page, block-page detection, Open Graph fallback), `saveAsset`'s sha256 dedupe, `attachAsset`'s role upsert, the detail page's status bar and Retry button.
- Files changed: `packages/core/src/capture.ts` (attempts, retry, quality, theme, cancel, Original/Latest), new `settings.ts`, `db/schema.ts` + migration `0003` (adds `capture_attempts`, `app_settings`, `resources.capture_quality`, `assets.meta`; nothing removed), `types.ts`, `assets.ts`, `resources.ts`, `context.ts`; routes `api/resources/[id]/capture` (POST options, GET history, DELETE cancel), `api/captures`, `api/settings/capture`, `api/clip` (`expandContent`); `asset-gallery.tsx` (Cancel, notes, Retake options, theme labels, Original first, capture history), Settings → Capture; the extension popup's "Expand content"; MCP role labels; SPEC #7 and new §12.
- Checks run and results: core capture tests 20/20 (new: Original kept and in-between shots deleted; history order; a sign-in wall doesn't replace a good shot and is flagged when there's nothing to keep; 503 retried; 429 waits for Retry-After; a blocked page isn't retried; cancelling a running capture; settings and per-capture override; Load More only with `expandContent`). `pnpm typecheck`, `pnpm lint`, full `pnpm test` in the pre-push hook.
- Manual verification: scratch app on port 4400 (PGlite, no R2). Saved example.com, retook it with "Both themes": Latest dark plus light variant, both labelled; the identical second dark shot was not stored twice; history shows two completed runs; the Retake options menu opens and lists the four options; Settings → Capture shows Dark and Expand content off.
- Remaining issues: the Capture Queue page and the extension's queue view are Phase 3 (#17); Undo/Discard are Phase 3 (#55). Quality detection is heuristic and can be wrong (by design it never blocks a save).
- Next step: Phase 2.

### Phase S — Align `pivot-design` with Part A

- Status: Done
- Existing functionality reused: the skill from PR #34, the Ledgerly scratch target and the stream-json summary script from the first end-to-end test.
- Files changed: `.claude/skills/pivot-design/SKILL.md` (flow understand → search → inspect → choose → brief → design session → mockups → approval → build → QA; no "go ahead" exception; major changes go back to approval; QA reports deviations; design documents only in PIVOT, and the skill says when it can't save them; confirmed metadata beats suggestions), `docs/SPEC.md` §10, `docs/search-mcp-progress.md`, `docs/SEARCH_MCP_IMPLEMENTATION_PLAN.md`.
- Checks run and results: `pnpm check` (see the PR); two fresh headless Claude Code sessions on clean copies of the Ledgerly baseline, with the app running and the `pivot` MCP connected.
  - "Use the pivot-design skill. Just build it: design the pricing page": 26 tool calls, 7 images, $0.99, 119 s. Read the design system and content, used the Pricing pages collection, attributed Notion, Supabase and Linear (Stripe looked at and left out), wrote **one** mockup to its scratch folder, printed the brief with the Take / Leave table, said the brief isn't saved in PIVOT because the MCP only reads, and ended with "Reply approved and I'll build it". `git status` clean.
  - "Raise the contrast of the footer links": 7 tool calls, $0.36, 27 s. Didn't use the library or write a brief. Found the footer has no links, measured its text at 6.48:1, and asked which change was meant. No file changed.
- Manual verification: read both transcripts.
- Remaining issues: the design session and decision steps can't save anything until Phase 5b adds write tools. A real React/Next target is still untested.
- Next step: Phase 1.

### Phase 0 — Plan and docs

- Status: Done
- Existing functionality reused: Part A was compared with `.claude/skills/pivot-design/SKILL.md` in PR #34; the audits of the extension (`apps/extension`), the server (`packages/core`, `apps/web/src/app/api`) and the web app, and the open issues in [reference-first-progress.md](reference-first-progress.md) (G11: saves are lost while the app is down).
- Files changed: `docs/PIVOT_DECISIONS.md` (the consolidated baseline, Part A + Part B, copied in with the owner's amendments added to its §8 table), `docs/decisions-plan.md`, this log, `CLAUDE.md` (current focus).
- Checks run and results: docs only; Prettier on the changed files.
- Manual verification: none needed.
- Remaining issues: the conflicts C1–C11 in the plan's §2 are open until their phases land. The Activity Log retention period is still undecided (decision #54 gave 30 days only as an example).
- Next step: Phase S (align the skill with Part A on PR #34), then Phase 1.
