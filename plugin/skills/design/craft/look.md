# Craft: the look of a new console

For a product that has no design system yet: no `DESIGN.md`, no brand guide, no screens to read one from. Choosing the look is its own step, **before** the screens, because every screen inherits it and nobody can judge it from a list of tokens. A project that has a system skips this file.

## The look round

Round 1 is the look, not the screens. Two or three versions (one when the user said so), each a static file of two pages:

1. **The busiest screen,** in its real shell, with a believable day's data. The same screen and the same content in every version, laid out as its style does.
2. **The sheet:** the grounds and colours with their roles and contrast, the type scale in real words, spacing, corners, icons, and each shared part in all its states: buttons, field, select with its list open, calendar open, tabs, badges, a table row (rest, hover, selected), menu, dialog, toast, the sidebar open and folded.

**Each version is another of the house styles** ([house.md](house.md): Quiet, Big figures, Ruled, Warm), the two or three that fit this client best, unless the client's own words or brand ask for another. Start from its stylesheet, then make it this client's: accent, typeface, the thing to remember. **Never the same style twice,** and never one look in three accent colours. Give each a name and its because, from this client: who sits in front of it, for how long, in what light, and what the trade already looks like. When the user picked references, take values from them (`get_reference` gives a captured page's real fonts and colours); with none, from the trade itself.

**Tell the user what this round is for:** "Pick the look here, in the chat or with Send to Claude. Approve comes later, with the screens." If they press Approve anyway, that is their pick, not a go-ahead to build: save a `major_change` brief that says so, which reopens the session, and go on to the screens.

**Then the screens,** all in the picked look, with what they asked to change. The directions now differ in how the work is organised. Write the look down as the `DESIGN.md` draft and send it with that round (`designSystemChange`), so approving the screens approves both.

## What makes it look designed

- **A ground with a temperature.** Neutrals lean slightly toward the product's hue, in three clear levels: the shell, the page, what lies on it. Plain white with grey borders is what no decision looks like.
- **Type carries the character.** One family with a voice, or two with different jobs. A real step between the page title, a section and the text: when all three look alike, the page looks unfinished.
- **One accent, spent on purpose:** the primary action, the current place, focus. States have their own colours, tuned together: the same lightness, the same strength.
- **Edges agree.** One way to separate things (space, ground or line), one corner family, at most one shadow, for what floats.
- **The shell is part of the look:** a mark or a wordmark with care, icons of one weight, a clear current item, room between groups, the person and their role at the end. An empty grey column with two links is not a sidebar yet.
- **One thing to remember,** from the trade itself: how a plate, a ticket, a label or a dial is drawn. One, used where it means something.

Put the versions side by side before you send them. If you can't say in five words how they differ, or the user could mistake one for a template, go back.
