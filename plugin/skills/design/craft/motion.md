# Craft: motion in an app

An app used all day should feel quick and alive, never busy. Every app screen gets the **everyday set** below unasked. Only the user's own words turn it off.

## The feel

- **Motion answers one of three questions:** did it hear me, where did this come from, what just changed? If it answers none, leave it still.
- **The more often, the less.** What people do a hundred times a day answers in 100 ms or stays still.
- **Fast in, faster out.** Leaving takes about two thirds of arriving.
- **Things start moving at once** and settle: ease-out to arrive, ease-in-out to travel across the screen. Never ease-in. No bounce; only a sliding marker may give a hair (2%).
- **Leaving is half of it.** What stays behind fills the empty room in the same movement; it never waits and then jumps.
- **It can be interrupted.** Use transitions, not keyframes, for what a person can reverse halfway: a menu, a drawer, a toggle.
- **Only transform and opacity move,** so nothing around them jumps. Two exceptions, both one short movement: a row that opens (`grid-template-rows` from `0fr` to `1fr`), and content that makes room for a panel (`grid-template-columns`).

Declare these once on `:root`, or map them to the project's own tokens, which win; [house.css](house.css) has its own, softer:

```css
--motion-fast: 120ms;
--motion-base: 180ms;
--motion-slow: 260ms;
--ease-out: cubic-bezier(0.22, 1, 0.36, 1);
--ease-move: cubic-bezier(0.65, 0, 0.35, 1);
```

## The everyday set

| Where                          | What it does                                                                                                          | Time       |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------- | ---------- |
| **Hover, focus**               | colour, border and shadow ease; the focus ring appears at once                                                        | fast       |
| **Press**                      | the button gives a little (scale 0.98) and comes back                                                                 | fast       |
| **Menu, select, popover**      | fades and grows from 0.97, from the corner nearest its trigger                                                        | fast       |
| **Tooltip**                    | waits about 400 ms, then fades; the next one along opens at once                                                      | fast       |
| **Dialog**                     | the ground dims, the dialog fades and rises 8px                                                                       | base       |
| **Drawer, side panel**         | slides in from its edge while the ground dims                                                                         | slow       |
| **Panel beside content**       | the panel slides while the content next to it grows or shrinks with it (`grid-template-columns`), opening and closing | slow       |
| **Tabs, segmented control**    | the marker slides to the new place; the content cross-fades, its frame stays                                          | base       |
| **Row or section that opens**  | grows to its height while the chevron turns; the rows below move with it                                              | base       |
| **Switch, checkbox**           | the thumb travels, the tick draws                                                                                     | fast       |
| **Something added or removed** | the new row fades in with a short tint; a removed one fades, then the gap closes                                      | base       |
| **Saved, copied, done**        | the button's own words or icon change to say so, then change back                                                     | base       |
| **Toast**                      | rises from its edge; the stack shifts to make room                                                                    | base       |
| **Loading to loaded**          | a skeleton in the final shape, then a cross-fade; nothing jumps. Under 300 ms, show no skeleton                       | base       |
| **A figure that changes live** | a short tint on the figure. It doesn't count up                                                                       | base       |
| **Sidebar that folds**         | the width moves once and the page with it, labels fade first; icons keep their place                                  | slow       |
| **Filter added or removed**    | its pill comes or goes; the rows left close up in one movement                                                        | base       |
| **Chart, other period**        | the same line or bars move to the new values; the axis cross-fades                                                    | slow       |
| **Moving between pages**       | the shell stays still; only the content fades, or nothing                                                             | fast, or 0 |

**One detail may be this product's own:** the thing people do most, or the moment the work is done. Name it in the brief as M1 and give it care. One, not five.

**What didn't change isn't drawn again.** Opening, closing or picking touches the panel and one row; the list around them keeps its elements. A list built anew plays its entrance again, and people see it blink. Give an entrance only to what is really new.

**Stays still:** a table while someone sorts it or types in its search, text being typed, anything reached with the keyboard over and over (a command menu opens at once), page entrances, and a chart whose data didn't change.

## For people who asked for less

Under `prefers-reduced-motion: reduce`, nothing travels, grows or slides: colour and opacity may still ease, 120 ms at most, and anything that loops stops. Write that rule in the same file as the motion.

## In the brief and the mockup

- The brief's Motion line for an app screen: `Motion: standard — the everyday set, plus M1 <the one detail> (auto)`. List only what differs from the table: M1 and up to five more.
- **The mockup moves.** The set is CSS, so it runs on PIVOT's page: hover, press, a row that opens (`details`, or a checkbox and `:has()`), tabs. What needs a script (a drawer, a toast, a row added) goes in an interactive version.
- Tell the user which control to press, in which version.
