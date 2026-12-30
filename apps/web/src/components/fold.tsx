"use client";

import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A titled part of a page that folds: its name, what it holds in a word or two, and a chevron. A native `<details>`,
 * so several can be open at once and find-in-page reaches closed text. `open`/`onOpenChange` make it controlled.
 * `line` draws the hairline over it where folds stack in one column.
 */
export function Fold({
  title,
  summary,
  defaultOpen = false,
  open: controlled,
  onOpenChange,
  id,
  line = false,
  className,
  children,
}: {
  title: string;
  summary?: ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  id?: string;
  line?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [own, setOwn] = useState(defaultOpen);
  const open = controlled ?? own;
  return (
    <details
      id={id}
      open={open}
      onToggle={(e) => {
        const next = e.currentTarget.open;
        if (next === open) return;
        setOwn(next);
        onOpenChange?.(next);
      }}
      className={cn("group/fold min-w-0", line && "border-t border-divider", className)}
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg text-[14px] text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
        <h2 className="shrink-0 font-medium">{title}</h2>
        {summary !== undefined && <span className="min-w-0 truncate text-[13px] text-ink-muted">{summary}</span>}
        <ChevronDown
          aria-hidden
          className="ml-auto size-4 shrink-0 -rotate-90 text-ink-muted transition-[rotate] duration-(--t-base) group-open/fold:rotate-0 motion-reduce:transition-none"
        />
      </summary>
      <div className="space-y-3 pb-4">{children}</div>
    </details>
  );
}
