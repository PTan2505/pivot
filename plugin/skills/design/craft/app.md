# Craft: app screens

For consoles, dashboards, admin panels, settings and internal tools: places people come back to every day to get something done. Read [core.md](core.md) first, and [motion.md](motion.md) for how things move: an app screen without it feels dead.

**Familiar and calm.** Navigation, lists, forms and charts work and look the way people expect. The design is in the order, the space, the words and the states.

## Start from the job

1. **Who opens this screen, how often, and to decide what?** That picks what comes first and the density: a queue worked all day is dense and quick; a yearly setting explains itself.
2. **Read what exists.** The project's shell, components and neighbouring screens, and what the API really returns. A screen beside a list built last month looks and works like that list.
3. **Design what the product does.** Anything it can't do yet is marked **new, needs backend**, in the brief and on the mockup's note, never shown as if it worked. Leave out what isn't this product's job.
4. **Every line of the request lands somewhere.** List its tasks, rules and roles in the brief, each beside the screen and control that does it, or "not this round" and why. What starts the work counts too: somebody must be able to report the sickness that needs a replacement. A rule with two readings is a question to the user; until they answer, draw the stricter one and say so.

## The screen contract

The brief carries one per screen, and the mockup keeps it. Write it before you draw.

```md
**<Screen>** · <who uses it, how often> · leads with <the one thing>

- **Roles:** <what each role sees and can do; what is hidden, what is shown but locked, and why>
- **Controls:** <each control → what happens: opens a menu (its items) / opens a drawer, dialog or page (which) / changes what, where>
- **States:** <first use · loading · no results · one item · many · long names · error · no permission: what each shows and its next step>
- **Way in and out:** <from where; Back goes where; what is kept: filters, scroll, what was typed>
- **Data:** <each figure and column → the field it comes from; new, needs backend>
```

Then walk it as a user: press each control in your head. If you can't say what appears, the contract isn't finished.

## Shell and navigation

- The place for navigation, title, search and the main action is the same on every page.
- The current place shows in the navigation. Each item has an icon and a word, or none has an icon.
- **Breadcrumb or title, not both** saying the same thing. A deep page has a way back at the top left.
- **Levels stay apart:** where you are (workspace, project), what you look at (section), how you look at it (tabs, filters). A section with many pages of its own swaps the sidebar and offers Back, rather than nesting a third level.
- **A sidebar folds:** a button (and a key) takes it down to its icons, each with its name on hover, and the choice is remembered. It starts folded where the work needs the width, under about 1280px. On a phone it is a drawer. Two or three places may sit in a top bar instead, drawn with the same care.
- The current item's ground slides to the new place; folding moves as [motion.md](motion.md) says.
- Account, theme and rare choices fold into one menu.
- Tabs switch views of the same thing, look the same everywhere, and never move the frame.

## Show it plainly

Pick the most familiar form that answers the question. People should know it from the tools they already use.

| People ask                        | Show                                                   |
| --------------------------------- | ------------------------------------------------------ |
| How many, how much?               | a number with its unit                                 |
| Is it going up, are we there yet? | a line; one progress bar with what is left             |
| Which of many?                    | a list or a table, with search and filters             |
| What do I do next?                | a short list, each with its button                     |
| How far along, what is stuck?     | steps, or a board with columns                         |
| When, who is free?                | a calendar or a timeline                               |
| Where is it?                      | a map or a plan, only when the place decides something |

- **No invented pictures:** no level in a tank, no drops, dials, stacks or hatched units standing for a number.
- **Two tables on one screen:** keep the one that compares; the other gets its own page.
- **Fewer words.** What isn't needed to decide waits for a click.

## Tables and lists

- **One column, one meaning.**
- The name comes first and is the link. Numbers go right, their title with them, to the pixel. Search, first column and count start on one line, 20px from the card's edge. Actions go last, in a column wide enough for them.
- **Columns keep their place** when a filter, tab or page changes: set widths, don't let content choose them.
- **Widths follow the content, and the spare room is shared.** Give each column what its longest usual value needs, plus the same air. On a wide screen the rest goes to all of them in proportion, never to one: a hole after the name breaks the line the eye follows. Nothing wraps while another column stands half empty.
- **A row has one click:** its detail. Everything else sits in a menu at the end of the row; the most used one or two may be buttons.
- Status is a badge with a word, one style everywhere.
- Search, filters and the count sit together above the list. Active filters can be seen and cleared, one or all.
- Selecting rows shows how many, and what they can do.
- Adding lives where the new thing will appear: above the list, or as its last row.
- On a phone a wide table becomes rows with two or three facts.

## Dashboards and charts

The page a console opens on has its own file: [overview.md](overview.md). Read it before you draw one.

- **A dashboard is understood at first sight, by someone new.** Three to five plain questions, each in its own area (not always a card). The title says it in everyday words; beside it stands the answer: a figure with its unit, and a word for how it is ("0 late, all on time").
- **Familiar pictures:** a line, columns or a pie ([charts.md](charts.md)), progress with what is left, a short list. Colour or shape never says something alone: a late mark has its reason beside it.
- **What needs a decision leads, by name:** three lines at most, each with its button.
- **About 100 words,** 140 at most. More and nobody skims it; far fewer and people guess. The rest waits on its own page.
- **A screen worked in all day** (a queue, a schedule, a board) is not a dashboard: it has its own place in the navigation.
- **The frame runs to the foot of the window; the content ends where it ends.** The sidebar and the lines between panes belong to the frame: no box stuck in a corner.
- **Height goes only to what reads better taller:** a calendar, a map, a board, a conversation, the main chart. Space under a form, a list or a few figures is fine.
- **Nothing is there to fill a hole:** no extra chart, no gaps pulled apart, no stretched card.
- Each figure's label says what it counts; period and comparison only when they change the answer.
- **A chart needs a question,** and is one of the three in [charts.md](charts.md), drawn with its script. No question: a number or nothing.
- **What is drawn is true to the pixel.** Check two marks against their numbers: a "late" bar stops at now; one moment sits at one place in the header, the bar and the line; a curve reaches its last value; what is over looks different from what is planned.
- **Pieces that touch are one shape:** only the outer ends are round. The line for "now" lies above the bars.

## Forms and settings

- Labels above fields, always visible. A placeholder is an example, not a label.
- **Design the list, not only the closed box.** A select that opens the system's own list breaks the look at the moment people look closest. Use one shared listbox: the same surface as the menus, the chosen item marked, arrow keys, typing to find, Escape. On phones keep the system's picker.
- **A date opens a calendar.** Arrows and "Today" are for the next day; the date itself is a button that opens a month to pick from, drawn like the menus, with the days that hold something marked. Typing works too. A period picks its two ends in one calendar, with the usual ones (this week, last 30 days) beside it.
- One column; short related fields may share a row. A field is as wide as its answer.
- Help and rules before the mistake, the error right under the field after leaving it, and what was typed is kept: a choice that redraws the form leaves the words in their field, where people see them, not only in the data.
- **Say how it saves:** at once with a confirmation in place, or with one Save that shows there are changes. Never both on one page.
- Dangerous actions sit apart at the end, name what is lost, and prefer Undo to a question. Typed confirmation only when nothing can bring it back.

## Dialogs, drawers and pages

- **A dialog** for a short question or small form. **A drawer** for one item while the list stays in view. **A page** for anything with its own sections, or worth a link.
- A drawer has few words, in clear sections. If it scrolls for long, it is a page.
- **A panel beside a list** leaves the names readable at 1280px. When it can't, it slides over the list. The list gives and takes back its room in one move with it ([motion.md](motion.md)).
- **Typed words are never lost.** A click outside, Escape or Back keeps them, or asks first. The last button pressed twice works once.
- The button repeats the title's verb: "Remove Ann?" → "Remove member". Cancel is always there.
- **The last button stays in sight:** a long form scrolls above it. A toast never covers a control.
- Never a dialog on a dialog.

## States

- **First use** says what will be here, why it helps, and has the one button to start. **No results** repeats what was searched and offers to clear it. They are different screens.
- **Loading** keeps the shape of what comes. **An error** keeps what works, and has Try again.
- **No permission** says who can give it, and how to ask. Hide what someone will never have; show and explain what they could.
- **Waiting on someone else** (pending, requested, syncing) says on whom, and since when.
- Show the current status and what to do about it, not the steps passed.

## Draw it so it can be judged

- Show the screen inside its real shell, at its real size, with a believable day's data: a long name, an old item, something wrong.
- For a flow, make an interactive version: every control in the contract works, or is marked as not wired in a note.
- Draw the states on a States page, each labelled with what brings it up.
