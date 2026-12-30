---
name: audit
description: Audit a built web page or app for what a picture can't show: keyboard and screen reader use, 320px and zoom, dark mode, hand-written colours, loading speed. Use for "audit this", "is it accessible", "why is this page slow", or before a release. Not for looks (pivot:review, pivot:polish), backend speed or code review.
---

# Audit a build

The part nobody sees in a screenshot: can someone use this without a mouse, without seeing it, zoomed in, in the dark, on a slow phone?

Read [craft/jobs.md](../design/craft/jobs.md) and work as it says: look, report, ask, fix, prove. This skill changes step 2's script and adds what to judge.

## Look

1. **A production build,** served on this machine (`build`, then `start` or `preview`). On a development server everything but speed is still worth measuring, and speed is reported as not checked.
2. **Run the audit** on each page in scope, one command for all of them:

   ```bash
   node "<skill>/scripts/page-audit.mjs" http://localhost:4173/ http://localhost:4173/orders --out <scratch folder> --src <the interface's source folder>
   ```

   - It presses Tab and nothing else, refuses every request that could change data, and reaches only this machine. Add `--storage` for a page behind a sign-in, as jobs.md says; `--allow-origin` for an API on another local port.
   - About 15 seconds a page. `--no-speed` while fixing the rest.
   - Don't run a build or tests beside it: it times the page.

3. **Open `<page>-tab-order.png`.** Do the numbers go the way you read? Is there a way past the menu?
4. **Read the code for what nothing pressed:** every menu, dialog, drawer, form and list the page can open.

## Judge

The script's `must` and `should` are a start; you decide with the page's job in mind. What it can't tell, look for in this order:

1. **Dialogs, drawers and menus:** focus goes in when they open, stays in, and returns to the button that opened them; Escape closes. `<dialog>` with `showModal()` does most of it.
2. **Forms:** an error is written next to its field, tied to it (`aria-describedby`, `aria-invalid`), and focus goes to the first one. What was typed stays.
3. **What changes without a reload:** a saved, failed or filtered result is announced (`role="status"`, or `alert` when it can't wait), and focus isn't left on something that went away.
4. **Colour alone:** a state, a chart's line or a required field that only a colour tells apart.
5. **Dragging, hovering, swiping:** each has another way that a click or a key can do.
6. **Growth:** a list that draws every row, a picture without its size, a whole library loaded for one function.

**Is it real?** A finding you can't explain in terms of someone stuck, misled or waiting isn't a finding. Prefer the plain HTML element over adding `aria-` to a `<div>`: most faults here are a `<div>` that should have been a `<button>`.

## Report

jobs.md's table, with who it stops in the "wrong" column ("with a keyboard you can't open an order"). Above it, one line per area with the script's own numbers: keyboard, screen reader, widths, theme, speed. No score: a number hides the one thing that stops someone.

Under it, **what wasn't checked,** from the script's list and yours. A real screen reader is always on it, unless the user tried one. Never write "accessible" or "WCAG compliant": say what was tested.

## Fix

- One shared component often fixes ten findings: start there.
- Speed: take away before you tune. What isn't needed to open the page loads later or not at all. Measure the same build before and after, and give both numbers.
- A new library, another framework setting or a second theme is the user's decision: say what it would bring.
- Run the same command again, then go through the fixed parts with the keyboard yourself where a press is safe.
