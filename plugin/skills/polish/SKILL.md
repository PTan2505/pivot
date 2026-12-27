---
name: polish
description: Fix the finish of an existing page or app screen: alignment, spacing, borders, radius, type, colour, contrast, hover and focus, fit on phones. Use for "polish this", "clean up the spacing", "it looks off". Keeps layout, content and behaviour. For motion use pivot:animate; for a new look, pivot:redesign.
---

# Polish a screen

Same screen, finished. Nobody should be able to say what changed, only that it looks right now.

Read [craft/jobs.md](../design/craft/jobs.md) and work as it says, with [core.md](../design/craft/core.md).

## Look

1. **Run the check.** Its errors are your first list: edges, gaps, radius, double lines, contrast, cut-off text, missing hover and focus, a page that hugs one side. Read every `look` line too: most are what a careful person would circle.
2. **Find the system.** Which spacing steps, radii, type sizes, greys and button heights does the project really use? A value outside them is a slip, unless its place explains it.
3. **Compare with its neighbours.** Open the two screens beside this one. The same thing should look the same.
4. **Then your eyes,** at 1800, 1440 and 390: what is cramped, what floats alone, what shouts, which line could go?

## Judge

- Fix the cause. Three crooked buttons are usually one wrong component or token: fix it there when only this screen uses it, or offer it when others do.
- Prefer taking away: a border, a pill, a colour, a second size.
- Equal things equal, near things near, one thing first.
- Don't smuggle in a redesign. If it only looks right after moving things around, that is `pivot:redesign`.

## Fix

Values come from the project's tokens, never by eye. After fixing, the check has no open error, or each one left has its reason. Show before and after at the same width, and list the changes by kind ("4 gaps to the 8px step, 2 radii to 8px"), not line by line.
