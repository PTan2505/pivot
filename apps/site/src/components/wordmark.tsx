import { cn } from "@/lib/utils";
import { WORDMARK, WORDMARK_PARTS } from "@/wordmark";

export function Wordmark({ className }: { className?: string }) {
  return (
    <svg
      data-wordmark
      viewBox={`0 0 ${WORDMARK.width} ${WORDMARK.height}`}
      role="img"
      aria-label="PIVOT"
      className={cn("h-4 w-auto", className)}
    >
      {WORDMARK_PARTS.map(({ d, x, accent }) => (
        <path
          key={d}
          d={d}
          fillRule="evenodd"
          transform={x ? `translate(${x} 0)` : undefined}
          className={accent ? "fill-acc" : "fill-ink"}
        />
      ))}
    </svg>
  );
}
