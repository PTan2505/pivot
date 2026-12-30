# Craft: the look of a new console

For a product that has no design system yet: no `DESIGN.md`, no brand guide, no screens to read one from. A project that has a system skips this file.

**The look is settled: calm.** A console is a tool people keep open all day. It is neutral, light, compact and quick, and the work is the only thing that stands out. You don't invent a look for the trade: no colour field, no illustration, no picture of a tank for a water company or a stack of paper for a printer. What is this client's own is their words, their data, their logo and the order of things.

Only the user's own words or their brand change that. "Colourful", "playful", "like our green site" are such words. Their trade isn't one.

## Colour, counted

- **Ground, page, card, text and lines are neutral.** So are the sidebar, the title and every chart by default.
- **The primary action is black** on light and white on dark, or the brand's colour when there is a brand. One per page.
- **One accent,** for the one mark that matters: a bar, a line, a link.
- **Green, amber and red say a state,** as a small badge or a dot with its word. Never a whole card, row, column or button group.
- **Together, colour covers under 3% of the screen.** The check measures it: over 5% is a warning, over 10% an error. A brand's coloured sidebar is a reason to accept it; "it looked empty" is not.

It looks finished through space, type, alignment, good icons and careful states. When a screen feels bare, fix those. Never add colour.

## The look round

Round 1 is the look, not the screens. Two or three versions (one when the user said so), each a **static file of two pages**, whatever the brief says about roles, states and flows: those are drawn once, in the picked look. No scripts, no walk: `mockup-check.mjs` without `--interactive`. A line on the page or in the chat says what choosing something will do.

1. **The screen the user asked to see first,** or the busiest one, in its real shell with a believable day's data. The same facts in every version.
2. **The sheet:** colours with their roles, the type in real words, and the parts this screen uses in all their states, with a menu, a dialog and a calendar open. Drawn hover and focus carry `data-mockup-note`.

**The versions differ in layout, never in colour.** Each takes another frame from [house.md](house.md): the **set-in sheet**, the **open sheet**, the **ruled page**, the **dark sidebar**. Pick the ones that suit this work, and say why in a line: who sits there, how long, how many places the navigation holds. Then change what leads and how the areas are arranged. Two versions with the same boxes in the same places are one version.

When the user picked references, their layout and density come before the frames here.

**Tell the user what it is for:** "Pick the look here, in the chat or with Send to Claude. Approve comes later, with the screens." If they press Approve anyway, that is their pick, not a go-ahead to build: save a `major_change` brief that says so, which reopens the session, and go on to the screens.

**Then the screens,** all in the picked look, with what they asked to change. Write the look down as the `DESIGN.md` draft and send it with that round (`designSystemChange`), so approving the screens approves both.

## Before you send it

Put the versions side by side, next to any reference the user picked. Ask of each:

- Is anything coloured that isn't the one action, the one mark or a state? Take the colour out.
- Could it sit among the best work tools people already use, without looking loud or home-made?
- Would someone who isn't good with computers know where to look and what to press?
- Is there a drawing, a pattern or a clever shape that needs explaining? Use a number, a list or a chart from [charts.md](charts.md).
