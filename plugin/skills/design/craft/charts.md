# Craft: charts

**Three charts, the ones everybody can read: a line, columns, a pie.** Nothing else on a console, unless the user asks for it by name. No strips of squares, no pieces to count, no gauges, bubbles, heat maps or tiny charts in a table row. A calendar, a map and one progress bar are not charts and stay.

| The question                         | Draw                                                                                    |
| ------------------------------------ | --------------------------------------------------------------------------------------- |
| How does it change over time?        | `line`; the same days last month as a second, grey line                                 |
| How much in each week, hour, month?  | `columns`, up to 12 with their numbers on; two series at most                           |
| Which is the most, among names?      | `bars` (columns lying down), sorted, ten at most                                        |
| What is the whole made of?           | `pie`, two to five slices, each with its name and number beside it; the rest is "Other" |
| One or two numbers, or no comparison | the number, no chart                                                                    |

## Don't draw them yourself

[chart.mjs](../scripts/chart.mjs) draws all four, with the axis, the numbers, the value under the pointer and a table for screen readers. They work without scripts and at any width.

- In a build script: `import { line, columns, bars, pie } from "<design skill>/scripts/chart.mjs"`; each takes `{ title, labels, series: [{ name, values }], format: "₫#M", mark }` and returns markup. The top of the file lists the rest.
- From the command line: `node chart.mjs charts.json`. For charts that change in the page: `node chart.mjs --browser` prints the same functions as a script (`charts.line({ … })`).
- The stylesheet comes with `house-style.mjs`. In a project with its own system add `node chart.mjs --css` and map the names on `.ch` to its tokens. A chart library the project already has is used instead, drawn to these rules.

## What makes one good

- **The title is the question, the figure is the answer,** in words above the chart: "₫544M, ₫109M ahead of November". The chart only shows why.
- **Two charts on an overview, three at most,** and not the same kind side by side. Every other block is a number or a short list.
- **Room:** 180px high at least. Smaller than that, show the number.
- **One mark:** the accent is on the one thing that matters, now or the largest; the rest is quieter. `mark` says which.
- **From nought,** few gridlines, whole numbers on the axis, names of days written out. Never two scales in one chart.
- **Numbers once:** on the columns or on the axis, not both.

## The kind stays, the look follows the design

Plain is the default, not the goal: a chart belongs to the page it stands on. Take its corners, its weight and its colours from the design, the reference or the brand.

- **Start from a look:** `data-charts="soft"` (rounded, faded area, pale track), `"crisp"` (square, thin, dashed grid; add `straight: true` to the lines) or `"bold"` (thick, full area) on a box around the charts. Without it they are plain.
- **Then the design's own values,** on the same box: `--charts-mark`, `--charts-mark-end` for a gradient, `--charts-rest`, `--charts-1` to `-5` for slices, `--charts-round`, `--charts-ring` and the others at the top of [charts.css](charts.css).
- **One look on every page.** Cards with large round corners take soft charts; a ruled page takes crisp ones.
- **Style never costs reading:** the numbers stay in the text colour, neighbours stay apart, no shadow, 3D or pattern. A calm console keeps its colour count ([look.md](look.md)).
