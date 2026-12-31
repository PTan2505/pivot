# The public library: what waits for the owner

Everything that could be built without the owner's accounts, money or words is built (2026-12-31). What is here is theirs to answer. Each question says what was chosen meanwhile, so an answer of "fine" is enough. Nothing is online, and nothing below was decided for good.

Answer in the **Answer** column, or in the chat by number.

## Needed before the site can go online (step 5)

| #   | Question                                                | Suggested, or chosen meanwhile                                                                                                                                                                                                                                                                                                                  | Answer |
| --- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Q1  | Which domain?                                           | One you own, with the previews on `designs.` in front of it. Your passkey belongs to the name, so choose one to keep.                                                                                                                                                                                                                           |        |
| Q2  | Which account is the owner's: GitHub or Google?         | GitHub: its number is easy to look up. Only this account ever gets the owner's side.                                                                                                                                                                                                                                                            |        |
| Q3  | Which name and which contact address may be **public**? | None is filled in; the deploy refuses without them. An address made for this, not a personal one. They show on Terms, Privacy and to a blocked account.                                                                                                                                                                                         |        |
| Q4  | Is the licence right?                                   | A draft is on your Desktop, `pivot-house-style/thu-vien-cong-khai/LICENSE-draft.md`, not in this repository. It allows free use, also for clients and with source; it forbids passing the design on as a design. **Two lines to look at:** a finished product with public source code is allowed, and a breach can be put right within 30 days. |        |
| Q5  | Are the terms and the privacy page right?               | Written, at `/terms` and `/privacy` (`apps/library/src/papers.tsx`). They describe what the server does today. They name no country's law and no minimum age: a lawyer should say whether they need to.                                                                                                                                         |        |
| Q6  | Who reads Q4 and Q5 before the public does?             | A lawyer. The closed site can go online with the drafts, since only you use it.                                                                                                                                                                                                                                                                 |        |

[The guide](hosted-library-guide.md) has every screen and command of your part.

## Choices made meanwhile

| #   | Question                                                       | Chosen                                                                                                                                                                                                     | Answer |
| --- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Q7  | What does a stranger see while the library is closed?          | One page, "Not open yet", on every address, with a link to the owner's sign-in. It wasn't in the approved mockups. Any other account is refused and nothing of it is kept.                                 |        |
| Q8  | Terms and Privacy as pages, beside the footer's short dialogs? | Yes: Google asks for an address of each. The dialogs stay as approved, with "Read it in full". Also not in the mockups.                                                                                    |        |
| Q9  | How long are nightly backups kept?                             | 14 days, in the private bucket. A deleted account can stay in them that long, and the privacy page says so. Shorter is better for privacy, longer for safety.                                              |        |
| Q10 | `pivot-take` on npm?                                           | Not needed: the site serves it, and "Copy command" fetches it from there (`npx --yes https://…/take.tgz`). The name is free on npm today; publishing it would make the command shorter and is yours to do. |        |
| Q11 | Where are the real address's settings kept?                    | In `~/.pivot-library/site.env`, so your domain and account numbers aren't in the public repository.                                                                                                        |        |
| Q12 | Free or paid Cloudflare plan?                                  | Free to start. Its limit of 10 ms of computing for each request can only be measured online; the guide says where to look. The paid plan starts at $5 a month.                                             |        |

## About the designs

| #   | Question                                                                                                 | Suggested, or chosen meanwhile                                                                                                                                                                          | Answer |
| --- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Q13 | Nook, next 30 days: the layout first drawn, or the one with its own look?                                | Neither is published until you say. The first is too close to someone else's picture, so the second is the safe one.                                                                                    |        |
| Q14 | The prompts: how many trials does each of the other seven get?                                           | The requirement (I4) says three each. Clearwater CRM's was done. Suggested: one each first, three only where it goes wrong.                                                                             |        |
| Q15 | Are the three apps built from Clearwater CRM recognisably the same design?                               | Yours to judge: a bicycle workshop, a recruiting agency, a food bank.                                                                                                                                   |        |
| Q16 | Each design's prompt and report, read by you                                                             | Eight are prepared; you read each before Publish.                                                                                                                                                       |        |
| Q17 | When does the library open?                                                                              | When Q4 to Q6 are final and at least the eight are published. Opening is `OPEN=1` and one more deploy.                                                                                                  |        |
| Q18 | The filters of three designs: which style have the two Nooks, and which type and style has Console core? | PIVOT proposes none: they were saved as "Light", which isn't one of the styles, and the core has no page type. The rehearsal used Dashboard and Minimal. You pick them once on each one's Prepare page. |        |
| Q19 | Vet clinic has one open error in the mockup check                                                        | The colours of the Warm look you chose to keep. Publishing asks you to accept it by name.                                                                                                               |        |

## Requirements this work added

They follow from the approved ones, and hold unless you say otherwise. The numbers go on from [the requirements](hosted-library-requirements.md).

- **O1 (must).** The library is closed unless its settings say it is open. A missing or misspelt setting never opens it.
- **O2 (must).** Closed means closed to everyone but the owner: pages, pictures, previews, copying, links already handed out, and Claude Code. The page doesn't tell whether a design exists.
- **O3 (must).** Closing it again works at once, for accounts that were let in before.
- **O4 (must).** Putting it online is the owner's: the command asks for the site's name in a terminal, and an agent can't answer for them. `--check` sends nothing.
- **O5 (must).** No secret is in the repository, in the generated configuration, or in a message of the tools.
- **O6 (must).** A nightly copy that failed is shown to the owner on the Log page, and fails the night's job in Cloudflare.
- **O7 (must).** The privacy page says what the server does. Whoever changes one changes the other.
- **O8 (should).** A request's address isn't written in Cloudflare's log, because a personal link is an address.

## Only possible once it is online

- Signing in with real GitHub and Google accounts, and Claude Code itself.
- The computing time of a sign-in on the free plan (Q12).
- Safari, Firefox and a real phone. Here only Chromium was used; the browsers for the other two weren't downloaded.
- The site's speed over a real network. Here a design's main picture shows after 2.2 s on a slow phone (good is 2.5 s).
- A copied project on another computer with only Node.
- Step 6: publishing, the plugin naming the site's address, and the site taking the place of today's landing page (`apps/site`).
