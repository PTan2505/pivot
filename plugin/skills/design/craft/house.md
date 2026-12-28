# Craft: the house styles for app screens

What a console or tool looks like when nobody has said otherwise: modern, calm, simple, smooth. The user's own words come first, then the project's `DESIGN.md`, screens and brand; a house style fills the rest.

**There are four styles, one set of parts.** [house.css](house.css) holds the parts and the motion, and is the Quiet style by itself. [styles/big-figures.css](styles/big-figures.css), [styles/ruled.css](styles/ruled.css) and [styles/warm.css](styles/warm.css) go after it, one at a time. Copy the files into the mockup, embed the font, set `--accent` (and `--solid`, when the brand's colour is the primary action).

| Style           | Looks like                                                                    | Fits                                                     |
| --------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------- |
| **Quiet**       | one rounded sheet set into a shell, compact, nearly no colour                 | software, teams, settings, anything open all day         |
| **Big figures** | warm ground, large round cards, one turned over, the places in a bar on top   | owners and managers, few places, a day read at a glance  |
| **Ruled**       | one white page divided by hairlines, monospace figures, a sidebar with levels | operations, finance, stock: long tables, many categories |
| **Warm**        | cream ground, a rail of large tiles, softly tinted cards, chunky controls     | shops, clinics, schools, a counter or a tablet           |

## True of all four

- **The client's logo opens the navigation.** Folded, the mark stays alone.
- **Pages under a place** open below it in a sidebar; beside a rail, a bar or a folded sidebar they are a menu. The place stays marked.
- **Little colour, on purpose.** One primary action per page, one accent for the figure, line or bar that matters. Green, amber, red only say a state.
- **One family of type,** a modern grotesque that has the client's language.
- **Charts:** few gridlines, a value that follows the pointer. The widest one answers the page's first question.
- **Header:** title, quiet actions, the primary one at the right.
- **A list is one card:** its head holds the segmented control, search and filters; chosen filters stand there as pills with a cross. The count is at the foot.
- **Settings ask one question at a time,** each with its own help and Save, grey until something changed. What can't be undone comes last. They take over the navigation.
- **Light and dark** are equals. Quiet has a third face, a black shell with the light sheet in it (`data-theme` on `.app` and `.sheet`).

## What is each one's own

- **Quiet:** 14px text, titles 20, figures 28, controls 34. Sheet 16 round, cards 14. White cards with a hairline and a faint lift.
- **Big figures:** titles 36, figures 44, the lead card's 84. Cards 26 round, no lines, no sheet. The lead card is black on light; the chart beside it is hatched bars with one solid.
- **Ruled:** titles 16, rows 44, corners 7. Cells share their lines, edge to edge. No shadows. A state is a dot and a word. A setting is a line: the question on the left, the answer on the right.
- **Warm:** text 15, titles 28, controls 44, corners 14 to 22. The primary action is the warm colour, danger leans to rose so the two never look alike. Four soft tones tell people and kinds apart, never states. The page greets by name and opens with what needs doing, each with one button that turns into "Done" in place. No serif: cream, serif and terracotta together look generated.

Never mix two.

## How they move

Off at once, most of the way in 100 ms, then a long landing.

- **The raised piece slides** to the new choice, in the navigation and in every segmented control.
- **The sidebar folds** with the page, in one movement.
- **A new period bends the same chart** to its new shape; the figures cross-fade.
- **A filter taken away:** the pills and rows left close up.
- **A row opens** to its height while its arrow turns.
- **Saving** answers in the button, then with a small dark toast.

Times: [motion.md](motion.md).

Copy no reference: not its logo, pictures, words or exact layout.
