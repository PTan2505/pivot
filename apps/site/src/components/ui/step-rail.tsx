"use client";

import { STEPS } from "@/steps";
import { cn } from "@/lib/utils";

/** Process Stepper (21st, floo.design), as a sticky pill rail: the active step grows to show its name. */
export function StepRail({ active }: { active: string }) {
  const idx = STEPS.findIndex((s) => s.id === active);
  // Hidden on the first and last screens: inert keeps its links out of the Tab order there.
  const hidden = active === "ask" || active === "install";
  return (
    <nav
      aria-label="Steps"
      inert={hidden}
      className={cn(
        "js-only fixed bottom-4 left-1/2 z-50 -translate-x-1/2 transition-opacity duration-300 max-sm:hidden",
        hidden ? "pointer-events-none opacity-0" : "opacity-100",
      )}
    >
      <ol className="glass flex items-center gap-1 rounded-full p-1.5">
        {STEPS.map((s, i) => {
          const on = i === idx;
          return (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                aria-current={on ? "step" : undefined}
                className={cn(
                  "flex h-8 items-center gap-2 rounded-full px-2 font-mono text-xs transition-[background-color,color,padding] duration-300 sm:px-2.5",
                  on
                    ? "bg-ink text-bg sm:pr-3.5"
                    : i < idx
                      ? "text-ink2 hover:bg-raised"
                      : "text-muted hover:bg-raised",
                )}
              >
                <span className="tabular-nums">{s.n}</span>
                <span
                  className={cn(
                    "overflow-hidden whitespace-nowrap",
                    on ? "sr-only sm:not-sr-only sm:max-w-40" : "sr-only max-w-0",
                  )}
                >
                  {s.name}
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
