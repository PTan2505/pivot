# Craft: the house styles for app screens

Finished parts, type and motion for a console: modern, easy, smooth. The user's own words come first, then the project's `DESIGN.md`, screens and brand, then the idea you found in the trade ([look.md](look.md)). A house style finishes that idea. **It never supplies it:** the layout, the main picture and the colour are yours to find.

**There are four styles, one set of parts.** [house.css](house.css) holds the parts and the motion, and is Quiet by itself; [big-figures.css](styles/big-figures.css), [ruled.css](styles/ruled.css) and [warm.css](styles/warm.css) dress it. One command writes a whole style, typeface inside, for the mockup's `<style>`: `node <design skill>/scripts/house-style.mjs <quiet|big-figures|ruled|warm> [--lang vi] > look.css`. Then set `--accent`. When the brand's colour is the primary action, set `--solid` and `--on-solid` too, with `--solid-over: var(--ink)`.

| Style           | Looks like                                                                    | Fits                                                     |
| --------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------- |
| **Quiet**       | one rounded sheet set into a shell, compact, neutral, one strong colour       | software, teams, settings, anything open all day         |
| **Big figures** | warm ground, large round cards, one turned over, the places in a bar on top   | owners and managers, few places, a day read at a glance  |
| **Ruled**       | one white page divided by hairlines, monospace figures, a sidebar with levels | operations, finance, stock: long tables, many categories |
| **Warm**        | cream ground, a rail of large tiles, softly tinted cards, chunky controls     | shops, clinics, schools, a counter or a tablet           |

## True of all four

- **The client's logo opens the navigation.** Folded, the mark stays alone.
- **Pages under a place** open below it in a sidebar; beside a rail, a bar or a folded sidebar they are a menu. The place stays marked.
- **Colour where the work is.** The accents in the stylesheets are placeholders: bring the client's. What leads may fill a whole card with it. One primary action per page. Green, amber and red say a state.
- **Type:** each brings its own open face: Geist (Quiet, Ruled with Geist Mono), Be Vietnam Pro (Big figures), Manrope (Warm). The brand's, or one with more of this client's voice, replaces it; `--face <geist|be-vietnam-pro|manrope>` swaps it.
- **Charts:** few gridlines, a value that follows the pointer. The widest one answers the page's first question.
- **When a list is the right picture, it is one card:** its head holds the segmented control, search and filters; chosen filters stand there as pills with a cross. The count is at the foot.
- **Settings ask one question at a time,** each with its own help and Save, grey until something changed. What can't be undone comes last.
- **Light and dark** are equals. Quiet has a third face, a black shell with the light sheet in it (`data-theme` on `.app` and `.sheet`).

## What is each one's own

- **Quiet:** 14px text, titles 20, figures 28, controls 34. Sheet 16 round, cards 14. White cards with a hairline and a faint lift.
- **Big figures:** titles 36, figures 44, the lead card's 84. Cards 26 round, no lines, no sheet. The lead card is black on light; the chart beside it is hatched bars with one solid.
- **Ruled:** titles 16, rows 44, corners 7. Cells share their lines, edge to edge. No shadows. A state is a dot and a word. A setting is a line: the question on the left, the answer on the right.
- **Warm:** text 15, titles 28, controls 44, corners 14 to 22. The primary action is the warm colour, danger leans to rose so the two never look alike. Four soft tones tell people and kinds apart, never states. The page greets by name and opens with what needs doing, each with one button that turns into "Done" in place. No serif: cream, serif and terracotta together look generated.

Don't mix two styles' grounds and corners. Parts the stylesheet lacks (a map, a timeline, a gauge, a board) are drawn with its tokens.

## How they move

- **The raised piece slides** to the new choice, in the navigation and in every segmented control.
- **The sidebar folds** with the page, in one movement.
- **A new period bends the same chart** to its new shape; the figures cross-fade.
- **A filter taken away:** the pills and rows left close up.
- **A row opens** to its height while its arrow turns.
- **Saving** answers in the button, then with a small dark toast.

Times: [motion.md](motion.md).

Copy no reference: not its logo, pictures, words or exact layout.
