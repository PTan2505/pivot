"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

/** A second command under the install one: the line scrolls sideways instead of breaking, with a quiet Copy. */
export function CommandLine({ command, className }: { command: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* the command stays selectable */
    }
  };
  return (
    <div className={cn("bg-surface mt-2 flex max-w-full items-center gap-2 rounded-xl py-1.5 pr-1.5 pl-4", className)}>
      {/* Focusable so a keyboard can scroll a line wider than the screen. */}
      <code
        tabIndex={0}
        className="text-ink min-w-0 flex-1 overflow-x-auto rounded font-mono text-sm whitespace-nowrap"
      >
        {command}
      </code>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy: ${command}`}
        className="text-ink2 hover:bg-raised hover:text-ink grid size-9 shrink-0 place-items-center rounded-lg"
      >
        {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
      </button>
      <span role="status" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
    </div>
  );
}
