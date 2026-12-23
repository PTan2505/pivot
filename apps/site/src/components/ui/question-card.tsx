"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export const QUESTIONS = [
  {
    q: "How should it move?",
    options: ["Advanced: scroll-driven, 3D", "Standard: small transitions", "None"],
    answer: "Motion: advanced",
  },
  {
    q: "How many versions?",
    options: ["Three, side by side", "Two", "One"],
    answer: "Versions: three",
  },
  {
    q: "Design first for",
    options: ["Desktop, then phone", "Phone, then desktop", "Both equally"],
    answer: "Desktop first",
  },
];

/** The three questions play by themselves once the step is reached: each picks its recommended answer,
 *  the answer drops below as a chip, and the card turns to the next (about 4 s). */
const TIMELINE = [
  { at: 700, i: 0, picked: true },
  { at: 1500, i: 1, picked: false },
  { at: 2200, i: 1, picked: true },
  { at: 3000, i: 2, picked: false },
  { at: 3700, i: 2, picked: true },
];

/** Question card (21st, shehryarali8709): pages 1/3 → 3/3 when `play` starts; the first, recommended answer selects itself. */
export function QuestionCard({ play }: { play: number }) {
  const reduce = useReducedMotion();
  const [state, setState] = useState({ i: 0, picked: false });

  useEffect(() => {
    if (reduce) {
      setState({ i: 2, picked: true });
      return;
    }
    setState({ i: 0, picked: false });
    if (!play) return;
    const timers = TIMELINE.map((s) => window.setTimeout(() => setState({ i: s.i, picked: s.picked }), s.at));
    return () => timers.forEach(clearTimeout);
  }, [play, reduce]);

  const { i, picked } = state;
  const item = QUESTIONS[i];

  return (
    <div className="w-full max-w-[460px]">
      <div className="glass overflow-hidden rounded-[22px]" role="group" aria-label="Claude Code asks">
        <div className="relative min-h-[262px] p-5">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 24, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -24, filter: "blur(4px)" }}
              transition={{ type: "spring", stiffness: 260, damping: 28 }}
            >
              <p className="text-ink mb-4 text-lg font-medium">{item.q}</p>
              <ul className="space-y-1">
                {item.options.map((o, k) => {
                  const on = picked && k === 0;
                  return (
                    <li
                      key={o}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors duration-300",
                        on ? "bg-raised text-ink" : "text-ink2",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-[18px] shrink-0 place-items-center rounded-full border transition-colors duration-300",
                          on ? "border-acc bg-acc" : "border-[color:var(--muted)]",
                        )}
                      >
                        {on && <span className="bg-on-acc size-1.5 rounded-full" />}
                      </span>
                      {o}
                      {k === 0 && <span className="text-muted ml-auto font-mono text-[11px]">Recommended</span>}
                    </li>
                  );
                })}
                <li className="text-muted flex items-center gap-3 px-3 py-2.5 text-[15px]">
                  <Pencil aria-hidden className="size-[18px]" />
                  Something else…
                </li>
              </ul>
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="border-edge flex items-center gap-2 border-t px-4 py-3">
          <ChevronLeft aria-hidden className="text-muted size-4" />
          <span className="text-ink2 font-mono text-xs tabular-nums">{i + 1}/3</span>
          <ChevronRight aria-hidden className="text-muted size-4" />
          <span className="text-muted ml-auto rounded-full px-3 py-1.5 text-sm">Skip</span>
          <span
            className={cn(
              "rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-300",
              picked ? "bg-btn text-on-btn" : "bg-raised text-muted",
            )}
          >
            Continue ↵
          </span>
        </div>
      </div>
      <ul className="mt-4 flex flex-wrap gap-2" aria-label="Your answers">
        {QUESTIONS.map((x, k) => {
          const shown = k < i || (k === i && picked);
          return (
            <li
              key={x.answer}
              data-rest
              className={cn(
                "bg-surface text-ink2 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-xs transition-[opacity,transform] duration-300",
                shown ? "opacity-100" : "translate-y-1 opacity-0",
              )}
            >
              <Check aria-hidden className="text-acc-text size-3.5" />
              {x.answer}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
