# Craft: the look of a new console

For a product that has no design system yet: no `DESIGN.md`, no brand guide, no screens to read one from. Choosing the look is its own step, **before** the screens, because every screen inherits it and nobody can judge it from a list of tokens. A project that has a system skips this file.

## Start from the trade, not from a style

Before you open a stylesheet, answer five things in the brief, from the client's own words:

1. **What leads:** the one thing the busiest screen must say, and how big it deserves to be.
2. **The questions people ask it all day,** each with the picture that answers it at a glance ([app.md](app.md), "Show it as what it is"). A table is one of those pictures, never the default.
3. **What this trade already looks at:** its instruments, signs, boards, forms, labels and colours.
4. **Where the colour comes from,** and what gets a whole field of it.
5. **One thing to remember,** drawn from 3 and doing a job in the interface.

## The look round

Round 1 is the look, not the screens. Two or three versions (one when the user said so), each a static file of two pages:

1. **The busiest screen,** in its real shell, with a believable day's data. The facts are the same in every version.
2. **The sheet:** the grounds and colours with their roles, the type in real words, and the parts this screen uses in all their states, with a menu, a dialog and a calendar open. Drawn hover and focus carry `data-mockup-note`.

**Each version is another idea of the screen, not another dressing of one.** They differ in all of these: what leads and how large, the main picture, how the areas are arranged, where navigation sits, the colour, the typeface. **Test it:** shrink the versions to thumbnails and take the colour away. The same boxes in the same places are one version: compose the second again from its own idea.

Give each a name and its because, from this client: who sits in front of it, for how long, in what light. When the user picked references, take values from them (`get_reference` gives a captured page's real fonts and colours).

**The house styles come after the idea** ([house.md](house.md): Quiet, Big figures, Ruled, Warm). They are finished parts, type and motion to build with, and none of them is a layout to fill. Take the one that suits an idea, change it as far as the idea needs, or draw your own, unless the client's own words or brand ask for another. **Never the same style twice.**

**Tell the user what this round is for:** "Pick the look here, in the chat or with Send to Claude. Approve comes later, with the screens." If they press Approve anyway, that is their pick, not a go-ahead to build: save a `major_change` brief that says so, which reopens the session, and go on to the screens.

**Then the screens,** all in the picked look, with what they asked to change. Write the look down as the `DESIGN.md` draft and send it with that round (`designSystemChange`), so approving the screens approves both.

## What makes it look designed

- **Something is drawn.** On the first screen at least one thing is a picture made for this work, large enough to read from a step back. Words and rows alone look like a database.
- **Different things look different.** An alarm, a person, a deadline, a place and a record each have their own form. Everything as a row, or everything as a card, tires people and hides what matters.
- **Colour is present.** The lead may own a whole strong field. A second hue may tell kinds apart. The ground leans toward the product's hue in clear levels.
- **Type carries the character:** a real step between what leads, a section and the text.
- **Edges agree:** one corner family, one way to separate things, at most one shadow.
- **The shell is part of the look:** a mark with care, icons of one weight, a clear current item, the person and their role.

Put the versions side by side before you send them. Ask of each: would somebody who works there know it is theirs with the logo covered? Would they want to open it tomorrow? If not, go back.
