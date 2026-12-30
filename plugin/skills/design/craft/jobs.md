# How a job skill works

Shared by `pivot:review`, `pivot:animate`, `pivot:polish`, `pivot:flow` and `pivot:audit`. They work on a screen that exists: look, report, ask, fix, prove. `<skill>` below is the `pivot:design` skill's folder.

## 1. Find the screen

- What the user named: a page, a route, a component, a file, a mockup, or a version in a PIVOT design session. Nothing named: the page they are looking at or just worked on, said in one line. Really unclear: ask.
- Read its code, the shared components it uses, and the project's `DESIGN.md` or tokens. **The project's own rules win** over PIVOT's.
- One screen at a time, or one flow. "The whole app" becomes a list: do the screen used most first, and say so.

## 2. Look at it, don't only read it

- **A mockup file:** `node "<skill>/scripts/mockup-check.mjs" <file> --out <scratch folder>`, with `--interactive` when it has scripts.
- **A running page:** the same script with its address, `http://localhost:…`, and `--out`. It only looks: it presses nothing and blocks every request that could change data. Behind a sign-in, pass `--storage` with a state file the project's tests already have; never make one from the user's own session. Without one, look at the page in the browser tool the user is signed in to, and say that edges and contrast weren't measured.
- **Not running:** start it the way the project says, or ask the user to.
- Then open the screenshots at 1440 and 390 and look.
- **Never press a control on a running app** that could send, save, buy or delete. To see a menu or a dialog, use a story, a test page or the code.

## 3. Report

At most **ten findings, worst first**, in plain words. Fewer is fine. Nothing worth changing is a real answer: say so and stop.

| #        | Where                | What is wrong, as someone using it would say it | Fix                     |
| -------- | -------------------- | ----------------------------------------------- | ----------------------- |
| 1 · must | Members table, 390px | The date is cut to "27/12/202"                  | give the field 8px more |

- **must:** broken, missing, unreadable or misleading. **should:** it works, and it still looks unfinished.
- The same thing in many places is one finding with a count.
- Only what you saw or measured, with the number when there is one. What you couldn't check goes in one line at the end.
- Stay on your subject. Something serious outside it gets one line naming the skill that covers it.

## 4. Ask

`AskUserQuestion`: **Fix all (Recommended)** · **Only the musts** · **Let me choose** · **Nothing for now**. No tool: ask in the chat and stop.

Skip the question only when the user already said to fix it ("fix the animations on this page"): then report and fix in one go.

**Not yours to fix here:** another layout, order of content, navigation or flow, a shared component other pages use, or a new token. Say what it would take and offer `pivot:redesign`, where the user approves a mockup first. A finding is never a way around that.

## 5. Fix and prove

- The smallest change that solves each finding, in the project's tokens and components, on the project's branch rules. No new library.
- **Fix it in the shared component** when only its look was wrong, and use the shared one where a copy was drawn by hand ([components.md](components.md)).
- Look again with the same command and widths. Every fixed finding is gone, and nothing new came: compare the two reports and the screenshots.
- Answer with the findings and their state (fixed, left, why), before and after for the ones that can be seen, the files changed, and what is still unchecked. Don't commit unless asked.
- No design session and no brief for this. When the screen belongs to a PIVOT design session that is being built, record what the user decided there with `record_design_decision` (`kind: "change"`).
