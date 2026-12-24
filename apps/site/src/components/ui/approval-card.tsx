"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CircleHelp, CircleCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/** Approval Card (21st, Pasta UI): one question, one primary Approve. The passphrase fills itself in. */
export function ApprovalCard({ play, className }: { play: number; className?: string }) {
  const reduce = useReducedMotion();
  // The passphrase fills as the scroll goes on, after the comparison; only pressing Approve approves.
  const [dots, setDots] = useState(0);
  const [approved, setApproved] = useState(false);
  // After the comparison sweep, the passphrase fills (about 1 s) and Approve lights up.
  useEffect(() => {
    if (reduce) {
      setDots(10);
      return;
    }
    setDots(0);
    if (!play) return;
    const timers = Array.from({ length: 10 }, (_, k) => window.setTimeout(() => setDots(k + 1), 2900 + k * 90));
    return () => timers.forEach(clearTimeout);
  }, [play, reduce]);
  const ready = dots >= 10;

  return (
    <div className={cn("rounded-card bg-surface p-5 sm:p-6", className)}>
      {/* One live region, mounted from the start, so the approval is announced. */}
      <p role="status" className="sr-only">
        {approved ? "Approved: Slate & Mint." : ""}
      </p>
      <AnimatePresence mode="wait" initial={false}>
        {approved ? (
          <motion.div
            key="ok"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-start gap-3"
          >
            <CircleCheck aria-hidden className="text-acc-text mt-0.5 size-6 shrink-0" />
            <div>
              <p className="text-lg font-medium">Approved: Slate & Mint.</p>
              <p className="text-ink2 mt-1">Claude Code starts building this version, and nothing else.</p>
              <button
                type="button"
                onClick={() => setApproved(false)}
                className="rounded-pill text-muted hover:text-ink mt-4 px-0 text-sm underline underline-offset-4"
              >
                Undo
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div key="ask" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="flex items-start gap-3">
              <span className="bg-raised grid size-9 shrink-0 place-items-center rounded-xl">
                <CircleHelp aria-hidden className="text-ink2 size-5" />
              </span>
              <div>
                <p className="text-lg font-medium">Approve version 3, Slate & Mint?</p>
                <p className="text-ink2 mt-1">Claude Code builds only the version you approve.</p>
              </div>
            </div>
            <p className="text-muted mt-5 block font-mono text-[11px]" aria-hidden>
              Owner passphrase
            </p>
            <div
              role="img"
              className="bg-raised mt-1.5 flex h-11 items-center gap-1.5 rounded-xl px-3"
              aria-label={`Owner passphrase: ${dots} characters entered`}
            >
              {Array.from({ length: dots }, (_, i) => (
                <span key={i} className="bg-ink size-2 rounded-full" />
              ))}
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <span className="rounded-pill text-muted px-4 py-2.5 text-[15px]">Not yet</span>
              <button
                type="button"
                onClick={() => setApproved(true)}
                className={cn(
                  "rounded-pill bg-acc text-on-acc px-5 py-2.5 text-[15px] font-medium transition-[transform,box-shadow] duration-500 active:scale-[0.97]",
                  ready && "shadow-[0_0_0_6px_color-mix(in_oklab,var(--acc)_22%,transparent)]",
                )}
              >
                Approve
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
