---
name: design-system
description: Create, document, check or extend a project's design system, meaning its colours, type, spacing, shapes, motion and shared components, fitted to the client's industry and requirements. Use for "make a design system", "set up our tokens", "which components do we have", "is our UI consistent". Not for designing one page (pivot:design) or tidying one screen (pivot:polish).
---

# A design system

The set of decisions that lets the tenth screen look like the first. It belongs to the project, not to PIVOT: another client, another industry, another system.

Read [components.md](../design/craft/components.md) and [core.md](../design/craft/core.md); [motion.md](../design/craft/motion.md) for its motion.

## Which job is it?

| The project has                   | Do                          |
| --------------------------------- | --------------------------- |
| Screens, and nothing written down | **Read it out** of the code |
| Nothing yet, or a new brand       | **Create** one              |
| A system that people doubt        | **Check** it                |
| A system that lacks something     | **Extend** it               |

Say which one in a line before starting.

## Read it out

Follow [design-md.md](../design/design-md.md): from the code only, each value with its file, conflicts under Open questions, written only on the user's yes. Add an inventory of the shared components: path, variants, how many screens use it, and the copies that should be the same part.

## Create one

1. **Start from the client, not from a palette.** Ask what the request leaves open, at most four questions: the industry and who uses it, for how long at a time; what it must feel like, and what it must never look like; what is fixed (logo, brand colours, fonts, a rule from the law or the platform); where it runs (screens, light and dark, languages).
2. **Turn the answers into reasons.** A control room at night, a clinic, a toy shop and a bank need different density, contrast, sizes and tone. For an app that is rarely another colour: it stays neutral ([look.md](../design/craft/look.md)). Write each choice with its because: "large targets, because gloves". A choice with no because is a habit: change it or drop it. **An app starts from a [house style](../design/craft/house.md);** the brand wins.
3. **Look at how the industry looks,** in the user's PIVOT library first (`search_references`), to know what people expect and where this client can be itself.
4. **Two or three directions, on a real screen.** Follow [pivot:design](../design/SKILL.md) from the brief to the approval. Each mockup has two pages: the product's busiest screen, and a **sheet** of the system: colours with their roles and contrast, the type scale, spacing, shapes, icons, motion you can press, and every shared component in every state. A palette alone tells nobody anything. For an app, look.md says what goes on the sheet.
5. **After the approval, write it down:** `DESIGN.md` in the shape design-md.md gives, and the tokens in the form the project's stack reads (CSS variables, Tailwind theme, a TypeScript file). One source: DESIGN.md names the token file, it doesn't repeat it.
6. **Build the shared components** that the first screens need, not the whole catalogue.

**Name tokens by role, in two steps:** raw values (`--blue-600`) that only the second step uses (`--action`, `--action-text`, `--surface`, `--danger`). Components use roles only, so a new brand or a dark mode changes one place.

## Check it

Count, don't guess: colours, sizes, radii, shadows and times used outside the tokens, and how often; components that exist twice; shared components restyled from outside; contrast that fails; states missing. Report as [jobs.md](../design/craft/jobs.md) says, ten at most, with numbers and files, and ask what to fix. Merging two components is a change for every screen that uses them: list them first.

## Extend it

A new token or component is a decision for the whole product. Show it beside the parts it will live with, say what it replaces or why nothing there fits, and get the user's yes (a `designSystemChange` on a round, or a separate question). Then DESIGN.md, the tokens and the component change together.

## Done means

Someone who wasn't here can build the next screen from DESIGN.md and the components alone. Every value has a name, every name has a reason, and nothing in it came from habit.
