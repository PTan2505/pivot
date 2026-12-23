"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const MANAGERS = [
  { id: "npm", cmd: "npx pivot-studio" },
  { id: "pnpm", cmd: "pnpm dlx pivot-studio" },
  { id: "yarn", cmd: "yarn dlx pivot-studio" },
  { id: "bun", cmd: "bunx pivot-studio" },
];

/** Script Copy Button (21st, Magic UI): package manager tabs over one command, with copy feedback. */
export function ScriptCopyButton({ className }: { className?: string }) {
  const [pm, setPm] = useState(0);
  const [copied, setCopied] = useState(false);
  const cmd = MANAGERS[pm].cmd;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(cmd);
    } catch {
      /* the command stays selectable */
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className={cn("w-full max-w-[560px]", className)}>
      <div role="tablist" aria-label="Package manager" className="mb-2 flex gap-1">
        {MANAGERS.map((m, i) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={i === pm}
            onClick={() => setPm(i)}
            className={cn(
              "relative rounded-full px-3 py-1.5 font-mono text-sm transition-colors",
              i === pm ? "text-ink" : "text-muted hover:text-ink2",
            )}
          >
            {i === pm && (
              <motion.span
                layoutId="pm"
                className="bg-raised absolute inset-0 rounded-full"
                transition={{ type: "spring", stiffness: 400, damping: 34 }}
              />
            )}
            <span className="relative">{m.id}</span>
          </button>
        ))}
      </div>
      <div className="rounded-pill bg-surface flex items-center gap-2 p-1.5 pl-5">
        <code className="text-ink min-w-0 flex-1 truncate font-mono text-[15px] sm:text-base">
          <span className="text-muted select-none">$ </span>
          {cmd}
        </code>
        <button
          type="button"
          onClick={copy}
          className="rounded-pill bg-acc text-on-acc inline-flex shrink-0 items-center gap-2 px-4 py-2.5 text-[15px] font-medium transition-transform active:scale-[0.97]"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={copied ? "c" : "n"}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="inline-flex items-center gap-2"
            >
              {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
              {copied ? "Copied" : "Copy"}
            </motion.span>
          </AnimatePresence>
        </button>
        <span className="sr-only" role="status">
          {copied ? "Copied to clipboard" : ""}
        </span>
      </div>
    </div>
  );
}
