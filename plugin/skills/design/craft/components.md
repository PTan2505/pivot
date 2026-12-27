# Craft: shared components

One thing, one component, everywhere. A console feels solid because its tables, buttons and dialogs are the same ones on every page.

## Before you make anything

1. **Look for it.** Search the project's component folder, its UI library, its Storybook and the screens nearby for the thing by what it does, not only by name: a "Select", a "Dropdown" and a "Picker" may be one part.
2. **It exists: use it.** Nearly right: extend it with a variant or a prop, when every place that uses it stays the same. Never copy it and change the copy.
3. **It exists twice:** use the better one here, and tell the user about the other.

## When to make one

- **Used in two places, or about to be: make it shared.** That holds inside one screen too: three rows drawn the same way are one component and a list.
- **Always shared from the start:** button, icon button, field, select, checkbox, switch, tabs, badge, tooltip, menu, dialog, drawer, toast, table, pagination, empty state, skeleton, page header.
- **Used once, and odd:** keep it beside its screen. Don't build for a future nobody asked for.

## What a shared one has

- **It lives where the project keeps them,** in the project's naming, with nothing of one screen inside: no fixed texts, no data fetching, no page margins.
- **Variants by meaning** (`primary`, `danger`, `quiet`), sizes from the scale, never `blue2`. Few props: what callers really change.
- **Every state inside it:** hover, focus, pressed, disabled, busy, error, empty, long text, and its motion. A screen never restyles a shared component from outside.
- **Tokens only.** No raw colour, size or time.
- **Keyboard and names built in,** so that no caller has to remember them.
- A story or an example, when the project has them.

## In a mockup

The same rule, smaller: one class and one builder for each part, used on every page of it. Two buttons that differ by accident in the mockup become two components in the build. The brief's **Component API** line, or the DESIGN.md draft, lists each shared part: new, reused (its path) or extended.

## After the build

Say which components were reused, extended and created, with their paths. Search once more for copies: the same markup or the same classes in two files is a component nobody made yet.
