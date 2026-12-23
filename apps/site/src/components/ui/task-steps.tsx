"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type Row = { label: string; measure: () => string };

function lum(hex: string) {
  const c = hex
    .replace("#", "")
    .match(/../g)!
    .map((x) => parseInt(x, 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function toHex(rgb: string) {
  const m = rgb
    .match(/\d+(\.\d+)?/g)!
    .slice(0, 3)
    .map(Number);
  return "#" + m.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
}

const ROWS: Row[] = [
  {
    label: "Width, no sideways scroll",
    measure: () => `${window.innerWidth}px ${document.documentElement.scrollWidth <= window.innerWidth ? "✓" : "✗"}`,
  },
  {
    label: "Body text contrast",
    measure: () => {
      const s = getComputedStyle(document.body);
      const a = lum(toHex(s.color));
      const b = lum(toHex(s.backgroundColor));
      return `${((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(1)}:1`;
    },
  },
  {
    label: "Reachable by keyboard",
    measure: () => `${document.querySelectorAll("a[href], button:not([disabled]), [tabindex='0']").length} controls`,
  },
  {
    label: "Motion setting",
    measure: () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "reduced" : "full"),
  },
  {
    label: "Fonts loaded",
    measure: () => (document.fonts.check('16px "Geist Variable"') ? "Geist ✓" : "fallback"),
  },
];

/** Task Steps (21st, ddoemonn): checks tick in one after another; each value is measured on this page. */
export function TaskSteps({ play }: { play: number }) {
  const reduce = useReducedMotion();
  const [vals, setVals] = useState<(string | null)[]>(ROWS.map(() => null));
  // How many checks have run: once reached they run one after another (all at once with reduced motion).
  const [done, setDone] = useState(0);
  // Read after hydration, so the first render matches the prerendered HTML.
  const [still, setStill] = useState(false);
  useEffect(() => setStill(!!reduce), [reduce]);
  const running = done < ROWS.length && !still ? done : -1;
  useEffect(() => {
    if (reduce) {
      setDone(ROWS.length);
      return;
    }
    setDone(0);
    if (!play) return;
    const timers = ROWS.map((_, k) => window.setTimeout(() => setDone(k + 1), 350 + k * 480));
    return () => timers.forEach(clearTimeout);
  }, [play, reduce]);
  // Each check is measured the first time it is reached, then kept.
  useEffect(() => {
    setVals((old) =>
      old.map((x, i) => {
        if (x || i >= done) return x;
        const t0 = performance.now();
        const v = ROWS[i].measure();
        return `${v} · ${(performance.now() - t0).toFixed(1)}ms`;
      }),
    );
  }, [done]);

  return (
    <ol className="rounded-card bg-surface divide-y divide-[color:var(--edge)] px-5">
      {ROWS.map((row, i) => {
        const v = i < done ? vals[i] : null;
        return (
          <li key={row.label} className="flex items-center gap-3 py-4">
            <span
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-md transition-colors duration-300",
                v ? "bg-acc text-on-acc" : "bg-raised",
              )}
            >
              {v ? (
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 500, damping: 20 }}
                >
                  <Check aria-hidden className="size-4" />
                </motion.span>
              ) : running === i ? (
                <span className="size-3 animate-spin rounded-full border-2 border-[color:var(--muted)] border-t-transparent" />
              ) : null}
            </span>
            <span className={cn("text-[15px]", v ? "text-ink" : "text-ink2")}>{row.label}</span>
            <span className="text-muted ml-auto font-mono text-xs tabular-nums">{v ?? "—"}</span>
          </li>
        );
      })}
    </ol>
  );
}
