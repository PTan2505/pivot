"use client";

import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { Check, Minus, Plus, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MiniPage } from "./mini-page";
import { cn } from "@/lib/utils";

const NOTES = [
  { n: 1, text: "A bit smaller, it shouts.", pin: { x: 46, y: 30 }, card: { x: 104, y: 8 } },
  { n: 2, text: "Wider, two lines are enough.", pin: { x: 38, y: 58 }, card: { x: 104, y: 44 } },
  { n: 3, text: "Bolder.", pin: { x: 13, y: 88 }, card: { x: -38, y: 74 } },
];

/** Infinite canvas (21st, xevrion): a dot grid holding a version; notes drop onto it, you can drag to pan
 *  and zoom, and "Send to Claude" draws round 2 with the notes applied. */
export function FeedbackCanvas({ play }: { play: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [zoom, setZoom] = useState(1);
  const [round, setRound] = useState(1);
  // The scroll plays it: the three notes drop in one by one, then Claude draws round 2. Scrolling back undoes it;
  // the Send to Claude button still toggles the round by hand in between.
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (reduce) {
      setShown(3);
      return;
    }
    setShown(0);
    setRound(1);
    if (!play) return;
    const timers = [
      ...[1, 2, 3].map((n) => window.setTimeout(() => setShown(n), 250 + (n - 1) * 450)),
      window.setTimeout(() => setRound(2), 2500),
    ];
    return () => timers.forEach(clearTimeout);
  }, [play, reduce]);
  const done = round === 2;
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  // On touch screens the canvas pans sideways only, so a vertical swipe still scrolls the page.
  const [coarse, setCoarse] = useState(false);
  useEffect(() => setCoarse(window.matchMedia("(pointer: coarse)").matches), []);
  const fit = () => {
    setZoom(1);
    animate(x, 0, { type: "spring", stiffness: 260, damping: 30 });
    animate(y, 0, { type: "spring", stiffness: 260, damping: 30 });
  };

  return (
    <div>
      <div
        ref={ref}
        className="dots-bg rounded-card bg-surface relative h-[440px] overflow-hidden md:h-[560px] lg:h-[min(560px,64svh)]"
      >
        <motion.div
          drag={coarse ? "x" : true}
          style={{ x, y }}
          dragMomentum
          dragElastic={0.15}
          dragConstraints={{ left: -260, right: 260, top: -160, bottom: 160 }}
          className="absolute inset-0 cursor-grab active:cursor-grabbing"
        >
          <motion.div
            animate={{ scale: zoom }}
            transition={{ type: "spring", stiffness: 220, damping: 26 }}
            className="absolute top-1/2 left-1/2 w-[86%] max-w-[600px] -translate-1/2 md:w-[52%]"
          >
            <div className="relative">
              <MiniPage
                look="slate"
                className="aspect-[16/10] rounded-[10px] shadow-[0_30px_60px_-24px_rgb(0_0_0/0.7)] ring-1 ring-[color:var(--edge)]"
                headClass={done ? "text-[7cqw]" : undefined}
                leadClass={done ? "max-w-[86%]" : undefined}
                ctaClass={done ? "font-semibold text-[2.6cqw]" : undefined}
              />
              <span className="text-muted absolute -top-6 left-0 font-mono text-[11px]">
                Slate & Mint · round {round}
              </span>
              {NOTES.map((note, i) => (
                <motion.span
                  key={note.n}
                  data-rest
                  initial={{ opacity: 0, scale: 0.4, y: -30 }}
                  animate={shown > i ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.4, y: -30 }}
                  transition={{ type: "spring", stiffness: 380, damping: 16 }}
                  className={cn(
                    "absolute grid size-6 -translate-1/2 place-items-center rounded-full font-mono text-[11px] font-semibold shadow-lg",
                    done ? "bg-ink text-bg" : "bg-acc text-on-acc",
                  )}
                  style={{ left: `${note.pin.x}%`, top: `${note.pin.y}%` }}
                >
                  {done ? <Check aria-hidden className="size-3.5" /> : note.n}
                </motion.span>
              ))}
              {NOTES.map((note, i) => (
                <motion.div
                  key={`c${note.n}`}
                  data-rest
                  initial={{ opacity: 0, y: -24, rotate: -4 }}
                  animate={
                    shown > i ? { opacity: 1, y: 0, rotate: i % 2 ? 1.5 : -1.5 } : { opacity: 0, y: -24, rotate: -4 }
                  }
                  transition={{ type: "spring", stiffness: 300, damping: 18, delay: 0.12 }}
                  className="bg-raised text-ink absolute hidden w-[200px] rounded-xl p-3 text-sm shadow-[0_18px_40px_-18px_rgb(0_0_0/0.8)] md:block"
                  style={{ left: `${note.card.x}%`, top: `${note.card.y}%` }}
                >
                  <span className="text-muted mb-1 block font-mono text-[11px]">
                    Note {note.n}
                    {done && <span className="text-acc-text"> · done in round 2</span>}
                  </span>
                  {note.text}
                </motion.div>
              ))}
            </div>
          </motion.div>
        </motion.div>
        <span className="text-muted pointer-events-none absolute bottom-4 left-4 font-mono text-[11px]">
          Drag to pan
        </span>
        <div className="glass absolute right-3 bottom-3 flex items-center gap-1 rounded-full p-1">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))}
            className="text-ink2 hover:bg-raised grid size-8 place-items-center rounded-full"
          >
            <Minus aria-hidden className="size-4" />
          </button>
          <span className="text-ink2 w-12 text-center font-mono text-xs tabular-nums">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(1.3, +(z + 0.15).toFixed(2)))}
            className="text-ink2 hover:bg-raised grid size-8 place-items-center rounded-full"
          >
            <Plus aria-hidden className="size-4" />
          </button>
          <button
            type="button"
            onClick={fit}
            className="text-ink2 hover:bg-raised rounded-full px-3 py-1.5 font-mono text-xs"
          >
            Fit
          </button>
        </div>
      </div>
      <ol className="mt-3 space-y-2 md:hidden">
        {NOTES.map((note) => (
          <li key={note.n} className="bg-surface flex gap-3 rounded-xl p-3 text-sm">
            <span className="bg-acc text-on-acc grid size-6 shrink-0 place-items-center rounded-full font-mono text-[11px]">
              {note.n}
            </span>
            {note.text}
          </li>
        ))}
      </ol>
      <p role="status" className="sr-only">
        {done ? "Round 2: three notes applied." : ""}
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={() => setRound((r) => (r === 1 ? 2 : 1))}
          className={cn(
            "rounded-pill inline-flex items-center gap-2 px-5 py-3 text-[15px] font-medium transition-[background-color,color,transform] duration-200 active:scale-[0.97]",
            done ? "bg-raised text-ink" : "bg-acc text-on-acc",
          )}
        >
          {done ? (
            "Back to round 1"
          ) : (
            <>
              Send to Claude <Send aria-hidden className="size-4" />
            </>
          )}
        </button>
        <AnimatePresence>
          {done && (
            <motion.p
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              className="text-ink2 text-sm"
            >
              Round 2: three notes applied. In PIVOT, it is saved beside round 1 to compare.
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
