# Craft: the house style for app screens

What a console looks like when nobody has said otherwise: modern, calm, simple, smooth. The user's own words come first, then the project's `DESIGN.md`, screens and brand. This fills the rest, and it is a finished look: start from it and change little ([look.md](look.md)).

One command writes the stylesheet, typeface inside, for the mockup's `<style>`: `node <design skill>/scripts/house-style.mjs <quiet|big-figures|ruled|warm> [--lang vi] > look.css`. [house.css](house.css) holds the parts and the motion.

## Four frames, one calm look

| Frame            | Looks like                                                                                      | Suits                                       | Stylesheet                                                  |
| ---------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------- |
| **Set-in sheet** | a pale shell with the sidebar on it, the page as one rounded sheet; lists and settings in cards | most consoles; many places                  | `quiet`                                                     |
| **Open sheet**   | one white page, no cards; sections apart by space and a hairline, plain titles, large figures   | an overview, a few places, people new to it | `quiet`                                                     |
| **Ruled page**   | areas share hairlines edge to edge; compact rows, a sidebar with levels                         | operations, finance, stock: long lists      | [ruled](styles/ruled.css)                                   |
| **Dark sidebar** | a near-black sidebar beside a light page; nothing else is dark                                  | a product with its own strong frame         | `quiet`, `data-theme="dark"` on `.app`, `light` on `.sheet` |

**Only when the user asks for it:** [big-figures](styles/big-figures.css) (large round cards, places in a top bar) and [warm](styles/warm.css) (cream ground, large controls, for a counter or a tablet).

## The same in every frame

- **Sizes:** text 14, titles 20, figures 28, controls 34, rows 48. Three weights: 400, 500, 600.
- **Sidebar:** 232px; the logo, a search or the workspace, places in short groups with a quiet group name, settings and the person at the foot. Items are 32px, an icon and a word; the current one is a raised or slightly darker piece. It folds to its icons. Pages under a place open below it, or in a menu beside it when folded.
- **Header:** title, one line of help at most, quiet actions, the primary one at the right.
- **A list is one card** (or one ruled area): its head holds the segmented control, search and filters; chosen filters stand there as pills with a cross. The count is at the foot. Few columns, one line a row, a menu at the end.
- **Settings ask one question at a time,** each with its own help and Save, grey until something changed. What can't be undone comes last.
- **Charts** are a line, columns or a pie ([charts.md](charts.md)): grey, with one mark in the accent.
- **Type is part of the look:** Geist, with Geist Mono for figures in Ruled, in every language (`--lang vi` adds the Vietnamese letters, `--lang pl` and others the rest). Don't swap it for a face "made for" the language. Only a brand's font or the user's words replace it; `--face <geist|be-vietnam-pro|manrope>` does that. Big figures brings Be Vietnam Pro and Warm brings Manrope.
- **Light and dark** are equals.
- A brand's colour goes to `--solid` and `--on-solid`, with `--solid-over: var(--ink)`, and to `--accent`. It stays on the button and the one mark.

## How they move

- **The raised piece slides** to the new choice, in the navigation and in every segmented control.
- **The sidebar folds** with the page, in one movement.
- **A new period bends the same chart** to its new shape; the figures cross-fade.
- **A filter taken away:** the pills and rows left close up.
- **A row opens** to its height while its arrow turns.
- **Saving** answers in the button, then with a small dark toast.

Times: [motion.md](motion.md).

Copy no reference: not its logo, pictures, words or exact layout.
