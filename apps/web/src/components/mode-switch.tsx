"use client";

import { Moon } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { cn } from "@/lib/utils";

/**
 * Light or dark: a metal key. In light mode it stands up and light leaks from under it; pressed, it sinks, the light
 * goes into it and its moon glows. PIVOT follows the system setting until the owner picks a mode here; next-themes
 * remembers the pick. CSS draws the state from the mode on <html>, so the server HTML fits whatever the page opens in.
 */
const noop = () => () => {};

/** The change still running, so that a quick second press doesn't end with the first one's clean-up. */
let current: ViewTransition | undefined;

/** Changes the mode with light spreading from the switch, or going back into it (globals.css, M6). */
function shift(button: HTMLElement, mode: "light" | "dark", apply: () => void) {
  if (!document.startViewTransition) return apply();
  const root = document.documentElement;
  const { left, top, width, height } = button.getBoundingClientRect();
  const x = left + width / 2;
  const y = top + height / 2;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.style.setProperty("--light-x", `${x}px`);
  root.style.setProperty("--light-y", `${y}px`);
  root.style.setProperty("--light-r", `${r}px`);
  root.dataset.modeShift = mode;
  const run = document.startViewTransition(() => flushSync(apply));
  current = run;
  // the browser doesn't hit-test a page it is showing as a picture: a press ends the change and reaches what is under it
  const done = new AbortController();
  addEventListener("pointerdown", () => run.skipTransition(), { signal: done.signal });
  addEventListener(
    "click",
    (e) => {
      if (e.target !== root || !e.detail) return;
      const under = document.elementFromPoint(e.clientX, e.clientY);
      if (under instanceof HTMLElement || under instanceof SVGElement)
        under.closest<HTMLElement>("a, button, label, input")?.click();
    },
    { signal: done.signal },
  );
  run.ready.catch(() => {}); // skipped (a hidden tab, a second press): the mode still changed
  run.finished.finally(() => {
    setTimeout(() => done.abort(), 400); // the click comes after the press that ended it
    if (current !== run) return;
    delete root.dataset.modeShift;
    for (const name of ["--light-x", "--light-y", "--light-r"]) root.style.removeProperty(name);
  });
}

export function ModeSwitch({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  // false on the server and during hydration, true after: the theme is only known in the browser
  const mounted = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  const dark = mounted && resolvedTheme === "dark";
  const change = (e: MouseEvent<HTMLButtonElement>) => {
    const next = resolvedTheme === "light" ? "dark" : "light";
    shift(e.currentTarget, next, () => setTheme(next));
  };
  return (
    <button
      type="button"
      aria-label="Dark mode"
      aria-pressed={dark}
      data-mode-switch
      onClick={change}
      className={cn("group grid shrink-0 place-items-center rounded-full focus-visible:outline-2", className)}
    >
      <span className="grid h-7 w-12 place-items-center rounded-full mode-key transition-[scale] duration-(--t-fast) group-active:scale-[0.94]">
        <Moon aria-hidden className="size-4" strokeWidth={1.75} />
      </span>
    </button>
  );
}
