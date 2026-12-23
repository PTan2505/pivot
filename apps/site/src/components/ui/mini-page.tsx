import type { Look } from "@/steps";
import { cn } from "@/lib/utils";

/** This page's hero, drawn small in one look. Sizes follow the box (container units). */
export function MiniPage({
  look,
  className,
  headClass,
  leadClass,
  ctaClass,
  marks,
}: {
  look: Look;
  className?: string;
  headClass?: string;
  leadClass?: string;
  ctaClass?: string;
  marks?: boolean;
}) {
  return (
    // A picture of this page's hero: the real copy is on the page itself, so screen readers skip the copy.
    <div
      aria-hidden
      data-look={look}
      className={cn("lookbox bg-bg text-ink @container relative overflow-hidden", className)}
    >
      <div className="grid-bg absolute inset-0 opacity-70" />
      <div className="relative flex h-full flex-col p-[5cqw]">
        <div className="text-muted flex items-center gap-[2cqw] font-mono text-[2.1cqw]">
          <span className="text-ink font-medium">PIVOT</span>
          <span className="ml-auto">Docs</span>
          <span>GitHub</span>
          <span className="rounded-pill bg-btn text-on-btn px-[1.8cqw] py-[0.6cqw]">Install</span>
        </div>
        <p
          data-mark={marks ? "1" : undefined}
          className={cn("display mt-[7cqw] max-w-[80%] text-[8.6cqw] transition-[font-size] duration-500", headClass)}
        >
          Design the UI before Claude Code builds it.
        </p>
        <p
          data-mark={marks ? "2" : undefined}
          className={cn("text-ink2 mt-[3cqw] max-w-[64%] text-[2.5cqw] leading-snug", leadClass)}
        >
          PIVOT gives Claude Code a design process: real references, a brief, versions you approve, then a checked
          build.
        </p>
        <span
          data-mark={marks ? "3" : undefined}
          className={cn(
            "rounded-pill bg-acc text-on-acc mt-auto inline-flex w-fit items-center gap-[1.4cqw] px-[2.6cqw] py-[1.3cqw] font-mono text-[2.2cqw]",
            ctaClass,
          )}
        >
          npx pivot-studio
        </span>
      </div>
    </div>
  );
}
