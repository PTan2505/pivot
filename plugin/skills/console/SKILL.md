---
name: console
description: Design or redesign a console, dashboard, admin panel, back office, settings or internal tool with PIVOT, using references, a brief, mockups the user approves, then the build. Use for app screens full of tables, filters, forms and roles. Not for landing pages or shops, and not for small fixes to an existing screen (pivot:review, pivot:polish, pivot:flow, pivot:animate).
---

# Design a console

This skill knows consoles; the workflow is PIVOT's. **New screens:** follow [pivot:design](../design/SKILL.md). **Screens that exist:** follow [pivot:redesign](../redesign/SKILL.md). Read that skill first and keep its order and its gates: references, brief, mockups, the user's approval, build, QA. What is below fills them in for a console and wins where the two differ on a default, never on a gate.

**Read before the brief:** [core.md](../design/craft/core.md), [app.md](../design/craft/app.md), [motion.md](../design/craft/motion.md), [components.md](../design/craft/components.md); [look.md](../design/craft/look.md) and [house.md](../design/craft/house.md) when the project has no design system. They are the `ux`, `motion` and `qa` roles here, recorded with `set_design_stack` as `pivot:console`. No other skill is needed. When the user or the project names one for a role, use it for that role.

## What a console decides differently

| Step                        | For a console                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Understand**              | Who works here and how many hours a day; the two or three tasks they repeat; the roles; what the API really returns. Read the shell and two neighbouring screens before anything else.                                                                                                                                                                                                                                              |
| **Options**                 | Motion: standard, the everyday set. Screens: desktop first, 390px works. Specialists: this skill. The project's DESIGN.md is the style: don't offer others. **With none, and no screens to read one from,** the look is chosen first, in its own round: ask what is fixed (logo, colour, font) and which [house styles](../design/craft/house.md) could fit (propose two or three), then follow [look.md](../design/craft/look.md). |
| **References**              | By part, not by page: one for the table, one for the filters, one for the detail panel. **App screens only:** never the page that sells one. None for a part: say so and use the rules here.                                                                                                                                                                                                                                        |
| **Brief**                   | The **Screens** block: a screen contract for each one. This is the part that saves rounds.                                                                                                                                                                                                                                                                                                                                          |
| **Directions**              | In the look round they differ in character, on one same screen. After it, or when the project has a system, they differ in how the work is organised: what leads, list with a drawer or with a page, how areas split. Never in colour.                                                                                                                                                                                              |
| **Mockup**                  | Inside the real shell, with a believable day's data, interactive when there is a flow, a States page, and each role that sees something different.                                                                                                                                                                                                                                                                                  |
| **Before the user sees it** | The check, then **break it yourself** with a script in the browser: every task as every role, each final button pressed twice, each form left half filled by a click outside, Undo pressed, a search with no match, a detail open at 1280px. Then the `pivot:reviewer` agent, as `pivot:design` §7 says.                                                                                                                            |

## A whole console from scratch

1. **Choose the look** as [look.md](../design/craft/look.md) says, when there is none: a round of its own, with the busiest screen and a sheet of the parts.
2. **Agree on the map:** the areas, the pages in each, who sees what. One line per page in the brief.
3. **Design the shell and the busiest screen before the rest:** navigation (open and folded), header, table, detail. Everything else borrows from them.
4. **Then the others, in one interactive version,** reusing the same parts: one table, one form, one dialog, one empty state. A second kind of anything needs a reason.
5. **Write the parts down** as [pivot:design-system](../design-system/SKILL.md) says, as you go (tokens, sizes, components, when to use which): that is the DESIGN.md draft the user gets with the round.

## Done means

Each task of the request can be finished by hand in the prototype. Every contract line is on the screen. Each role sees only what it should. First use, loading, no results, an error and no permission are drawn. The everyday motion runs and calms down under reduced motion. The check has no open error at any width. You broke it and it held.
