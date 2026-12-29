# Craft: every surface

PIVOT's own rules for how an interface looks and reads. The user's words, the project's `DESIGN.md` and the approved brief come first; these fill what they leave open. `scripts/mockup-check.mjs` measures the ones a machine can. The rest you judge by looking at the render, never at the code.

## Order of attention

- **One thing leads.** Name it before you draw: the fact or action this screen exists for. Blur your eyes at the render: the lead, the second thing and the groups should still be there, in that order.
- **One primary action per screen or dialog,** the thing done most there. The others step down: outline, then text. A panel beside the page may have its own. Decide it once and keep it: a button never changes its look because something else opened or closed.
- **Weight comes from size, space and position first,** then a field of colour, then font weight. If everything is bold, nothing is.
- **Say it once.** A title that repeats the breadcrumb, a caption that repeats the title, a label that repeats its value: remove one.
- **Everything earns its place.** For each element, name the question it answers. No answer, no element.

## Space

- **Near means related.** Space inside a group is clearly smaller than the space around it, about half or less. A heading sits closer to what it names than to what comes before it.
- **Use the project's scale,** and use its range: tight inside, generous between. The same gap everywhere reads as a list of parts.
- **Give things air before you give them lines.** Space first, then a change of ground, then one border. A border inside a border, or a border around an icon that already sits in a bordered row, is one line too many.
- **Equal things are equal:** same height, same padding, same gap, on one line. Fields, selects and buttons in one row share a height and a corner.
- **Content fills its area or sits in the middle of it.** A narrow column stuck to the left of a wide screen looks unfinished: check at 1800px, not only at 1440. A width limit the project already has explains it, but doesn't excuse it: on a new screen, centre the content or let it fill; on an old one, propose it.
- **Corners nest:** an inner radius is the outer one minus the padding between them.

## Type

- **Few sizes, clear steps.** Three or four on a screen, each step obvious. A group heading is larger or bolder than the text under it.
- **Long text:** 60–75 characters a line. Never centre more than two lines.
- **Neighbours keep their distance at every width:** the words of two columns never run together, a long warning wraps inside its own column, and a button keeps the inset its card's text has.
- A control's spoken name starts with the words it shows.
- **Numbers that are compared line up:** tabular figures, right aligned in columns, one unit and one precision.
- **Plan for real words.** Try the longest name, the longest translation, zero, one and thousands. Decide what wraps, what is cut with an ellipsis, and where the full text can then be read.

## Colour

- **Colour means something, and there is enough of it to mean it:** what leads, an action, a state, a kind of thing. A screen whose only colour is in small words looks unfinished; one where every block is coloured has no lead.
- **Text needs 4.5:1,** large text and the shapes of controls 3:1, on the ground it really sits on. Secondary text is quieter, not unreadable: placeholders and captions count too.
- **Never colour alone.** A state also has a word or an icon.
- **One meaning, one colour,** on every screen.

## Things that respond

- **Anything clickable shows it** at rest, and answers to the pointer, the keyboard, the press and the wait. Draw each: hover, focus, pressed, disabled, busy.
- **A field in use has one clear edge:** its border takes **the primary action's colour,** never a default blue, with a soft ring touching it. Never a second line, inside or around. The same for mouse and keyboard, since both are about to type there.
- **A press answers at once.** Work longer than a moment shows progress where the user is looking, and the button can't be pressed twice.
- **What opens, opens from its trigger,** stays inside the screen, closes with Escape and a click outside, and gives focus back.
- **Motion explains a change.** Short, ease-out, and calmer for people who asked for less. App screens follow [motion.md](motion.md).

## Words

- **The product's own nouns, one per thing.** Pick "member" or "user" and keep it.
- **Buttons say what happens:** a verb and its object, "Remove member", never "OK" or "Submit".
- **An error says** what failed, why when known, and what to do next.
- **Plain and short.** Cut an introduction that says what the heading said. No "seamless", "powerful" or "effortless".
- **Real content.** Believable names, dates and numbers that add up across the screen. Never lorem ipsum, never ten identical rows.

## What gives a generated page away

Any of these makes people stop trusting the rest. Leave them out, unless the project's own design has them:

- **a line down one side of a card, row, menu item or alert, in any colour,** white, grey and silver included, however thin. Selected is a change of ground, a bolder word or a tick; a warning is an icon and a word. A line between two panes or columns, a quote's rule and a timeline are structure and stay;
- gradient text, glows, glass, or a shadow under everything;
- a small label in capitals above each heading;
- a pill around every word, an icon in a tinted square beside every title;
- the same card, three or six times, because the grid had room;
- emoji for icons, and "Welcome back" for a title.

## Icons and pictures

- One set, one stroke, one size per role, drawn by the set and not by you. An icon alone needs a name on hover and for screen readers.
- If a sibling has an icon, each has one, or none does.

## Before you call it done

Look at the render at every width and ask: What would the user circle? A crooked edge, a cramped corner, a grey nobody can read, a control that does nothing, a word that isn't theirs. Fix that first.
