---
name: animate
description: Review and improve the motion of an existing web page or app screen, such as hover, press, menus, dialogs, drawers, tabs, loading and transitions. Use when a UI feels stiff, dead, slow, jumpy or overdone, for "add animation", "make it feel alive" or "check the animations". Not for a new page design, or for making videos.
---

# Animate a screen

Make it answer, and make it calm. Missing motion makes an app feel dead; too much makes it slow.

Read [craft/jobs.md](../design/craft/jobs.md) and work as it says, with [craft/motion.md](../design/craft/motion.md): its everyday set is what an app screen should have. For a landing page or a scroll-driven one, read `pivot:design`'s [motion.md](../design/motion.md) too: its Advanced work needs a preview and the user's approval, so it goes to `pivot:redesign`.

## Look

1. **List what this screen has** from the everyday set: which menus, dialogs, rows that open, tabs, toasts, loading states. Only those rows count.
2. **Read how each one moves today** in the code: the property, time, curve, where it starts from, how it leaves, and what happens under reduced motion. The script tells you how many controls snap; the code tells you why.
3. **See it.** On a mockup or a story, trigger each one and watch it, at normal speed and in the browser's slow-motion animation panel when you have one. When you couldn't, write "read in the code, not seen".

## Judge, in this order

1. **Breaks or hurts:** moves under reduced motion, traps a click while it runs, shifts the layout, animates width, height, top or left where transform would do, runs forever.
2. **Missing:** something appears, goes or changes and the eye can't tell where it came from.
3. **Wrong:** too slow for how often it happens, ease-in, a menu that grows from its centre, leaving slower than arriving, `transition: all`.
4. **Too much:** motion that answers no question. Taking one away counts as an improvement.

In the table, "Fix" is exact: `transform, opacity · 120ms · --ease-out · from the trigger's corner`.

## Fix

- Use the project's motion tokens, or add the five from craft/motion.md once, in the project's own token file. Same thing, same motion, everywhere.
- CSS first. A library only when the project already has it and the thing needs it: leaving the page, reordering, dragging.
- Write the reduced-motion rule with it, in the same place.
- Prove it: the script's `no-motion` and `no-reduced-motion` findings are gone, and you watched each change run, or say which you couldn't.
