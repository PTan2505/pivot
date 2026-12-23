"use client";

import { motion, useReducedMotion, type MotionValue, useTransform } from "framer-motion";
import { ArrowUp, LayoutDashboard, PanelsTopLeft, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { useMap } from "@/lib/motion";

/** The skill call comes first, as typed in Claude Code; it is drawn as a command chip. */
const SKILL = "/pivot:design";
const PROMPT = `${SKILL} Design a landing page for PIVOT. Show how it designs a page with you, step by step.`;

/** Prompt Box (21st, ds-spec): the request types itself in, then sends as you scroll on. */
export function PromptBox({ progress }: { progress: MotionValue<number> }) {
  const reduce = useReducedMotion();
  const [n, setN] = useState(PROMPT.length);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (reduce) {
      setN(PROMPT.length);
      return;
    }
    setN(0);
    let i = 0;
    let timer = window.setTimeout(function tick() {
      i += 1;
      setN(i);
      if (i < PROMPT.length) timer = window.setTimeout(tick, 22 + Math.random() * 28);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [reduce]);

  useEffect(() => progress.on("change", (p) => setSent(p > 0.22)), [progress]);

  const y = useMap(progress, [0, 1], [0, -60]);
  const typing = n < PROMPT.length;

  return (
    <motion.div style={{ y }} data-rest className="glass w-full rounded-[24px] p-4 sm:p-5">
      <div className="text-muted mb-3 flex items-center gap-2 font-mono text-xs">
        <span className="bg-acc size-2 rounded-full" />
        Claude Code
      </div>
      <p className="text-ink min-h-[3.4em] text-lg leading-snug sm:text-xl">
        {n > 0 && (
          <span className="bg-surface text-acc-text mr-1 rounded-md px-1.5 py-0.5 font-mono text-[0.85em]">
            {PROMPT.slice(0, Math.min(n, SKILL.length))}
          </span>
        )}
        {PROMPT.slice(SKILL.length + 1, Math.max(n, SKILL.length + 1))}
        {typing && <span className="bg-acc ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[3px] animate-pulse" />}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {[
          { icon: PanelsTopLeft, label: "Landing page", on: true },
          { icon: LayoutDashboard, label: "Dashboard" },
          { icon: Smartphone, label: "App screen" },
        ].map(({ icon: Icon, label, on }) => (
          <span
            key={label}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm",
              on ? "bg-raised text-ink shadow-[inset_0_0_0_1px_var(--edge)]" : "text-muted",
            )}
          >
            <Icon aria-hidden className="size-4" />
            {label}
          </span>
        ))}
        <span
          role="img"
          aria-label={sent ? "Sent" : "Send"}
          className={cn(
            "ml-auto grid size-10 place-items-center rounded-full transition-[background-color,color,transform] duration-300",
            sent ? "bg-acc text-on-acc scale-95" : "bg-raised text-ink",
          )}
        >
          <ArrowUp aria-hidden className="size-5" />
        </span>
      </div>
      <p
        className={cn(
          "mt-3 font-mono text-xs transition-opacity duration-300",
          sent ? "text-acc-text opacity-100" : "opacity-0",
        )}
      >
        Sent. Claude Code asks a few questions first.
      </p>
    </motion.div>
  );
}
