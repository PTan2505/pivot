import { Check, Copy } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Button, buttonClass } from "./button";

/** Copies a command; the label says so for a moment. */
function useCopy(command: string) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef(0);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setState("copied");
    } catch {
      setState("failed");
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 1600);
  };
  return { state, copy, label: { idle: null, copied: "Copied", failed: "Copy it by hand" }[state] };
}

/** A button's own label isn't read out when it changes, so the result is said beside it. */
const Announce = ({ children }: { children: string | null }) => (
  <span role="status" className="sr-only">
    {children}
  </span>
);

/** The page's main action: the install command on an accent pill. */
export function CopyCommand({ command, main, part }: { command: string; main?: boolean; part?: string }) {
  const { state, copy, label } = useCopy(command);
  const Icon = state === "copied" ? Check : Copy;
  return (
    <>
      <button
        type="button"
        onClick={copy}
        data-copy-main={main || undefined}
        data-part={part}
        aria-label={`Copy ${command}`}
        className={cn(buttonClass, "main-button bg-acc text-on-acc relative font-mono")}
      >
        <span className={cn("transition-opacity duration-200", label && "opacity-0")}>{command}</span>
        <span aria-hidden className={cn("absolute transition-opacity duration-200", !label && "opacity-0")}>
          {label}
        </span>
        <Icon key={state} aria-hidden className="fresh size-[18px]" />
      </button>
      <Announce>{label}</Announce>
    </>
  );
}

/** One command of the setup, with its own Copy button. */
export function CommandLine({ command }: { command: string }) {
  const { copy, label } = useCopy(command);
  return (
    <div className="rounded-card bg-surface flex items-center justify-between gap-3.5 py-3.5 pr-3.5 pl-5">
      <code className="font-mono text-base wrap-anywhere">{command}</code>
      <Button onClick={copy} aria-label={`Copy ${command}`}>
        <span key={label} className="fresh">
          {label ?? "Copy"}
        </span>
      </Button>
      <Announce>{label}</Announce>
    </div>
  );
}
