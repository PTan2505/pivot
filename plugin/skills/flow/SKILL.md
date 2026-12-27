---
name: flow
description: Check whether a web screen or flow works for its users: what each control does, the way back, empty, loading, error and no-permission states, roles, forms, confirmations. Then fill the gaps. Use for "is anything missing", "check the user flow", "handle the empty state". Not for looks or automated tests.
---

# Check a flow

Every dead end is found here instead of by someone at work.

Read [craft/jobs.md](../design/craft/jobs.md) and work as it says, with [app.md](../design/craft/app.md): its screen contract, tables, forms, dialogs and states.

## Look

1. **Write the contract of what exists,** one per screen, from the code and not from memory: roles, controls and what each really does, states, way in and out, data. "Nothing" and "not handled" are answers.
2. **Walk it as each role,** for the two or three things people come here to do. At every step: what do I see, what can I press, what if I'm wrong, how do I get back, what is kept?
3. **Then break it:** nothing there yet; one; four thousand; the longest name; a slow answer; a failed one; signed out halfway; a second click; Back; reload; a link sent to someone without access.
4. **Look at what the API can return** and find the answers the screen ignores.

## Judge

- **must:** a control that does nothing or something unexpected, work that can be lost, an action that can't be undone and isn't confirmed, a state that shows a blank, no way back, a role that sees what it shouldn't.
- **should:** the way is there and hard to find, a message that doesn't say what to do, a step that could go, a filter lost on the way back.
- A gap the product hasn't decided (who may cancel?) is a **question for the user**, not a finding you fill in. Ask at most three, with what you would do.

## Fix

Start with states and messages: they rarely change the layout. Use the project's own empty, error, loading and dialog components. A missing screen, another order of steps or a new role rule goes to `pivot:redesign`, with the contract you wrote as its start. Anything the backend can't do yet is said, never faked.

Prove it by reaching each state again: a story, a test, a mocked answer. A state you couldn't reach is unchecked.
