import { useId } from "react";
import { cn } from "@/lib/utils";

// PIVOT Titanium (brand kit, 2026-12-29): the wordmark with three metal blades turning round the O's centre. Each blade
// is a lit face and a shaded side; the side's steel comes from --blade-* tokens, so the mark is the kit's white version
// on dark and its black version on light. Source files: docs/brand/.
const LETTERS = {
  P: "M0 100V19C0 6.5 7 0 20 0H52C76 0 91 13 91 36C91 59 75.5 73 51 73H30V87Q30 100 17 100ZM30 49H48C56.5 49 61 44.6 61 36.3C61 28 56 24 48 24H35Q30 24 30 29Z",
  I: "M100 100V14Q100 0 114 0H130V86Q130 100 116 100Z",
  V: "M138 0H159Q170 0 173.5 11L195.5 71L216.4 10Q220 0 230 0H251L213 100H188Q179 100 175 90Z",
  T: "M341 26V14Q341 0 355 0H440V12Q440 26 426 26H406V86Q406 100 392 100H376V26Z",
};
const BLADES = [
  {
    id: "top",
    line: { x1: 469, y1: 306, x2: 562, y2: 554 },
    stops: [
      [0, "var(--blade-top-1)"],
      [0.46, "var(--blade-top-2)"],
      [0.8, "var(--blade-top-3)"],
      [1, "var(--blade-top-4)"],
    ],
    side: "M141 563C154 484 278 414 443 354C724 253 946 218 960 330C957 430 848 534 770 549C788 470 720 385 581 383C456 380 305 447 215 604C183 643 136 610 141 563Z",
    face: "M141 563C184 307 454 79 737 135C879 162 953 240 960 330C946 218 724 253 443 354C278 414 154 484 141 563Z",
  },
  {
    id: "left",
    line: { x1: 340, y1: 529, x2: 468, y2: 1125 },
    stops: [
      [0, "var(--blade-left-1)"],
      [0.22, "var(--blade-left-2)"],
      [0.45, "var(--blade-left-3)"],
      [0.7, "var(--blade-left-4)"],
      [1, "var(--blade-left-5)"],
    ],
    side: "M433 537C491 554 502 610 459 708C424 802 374 984 549 1132C456 1103 367 1000 343 866C314 722 374 534 433 537Z",
    face: "M433 537C345 509 124 606 139 721C163 913 334 1113 549 1132C456 1103 367 1000 343 866C314 722 374 534 433 537Z",
  },
  {
    id: "right",
    line: { x1: 670, y1: 648, x2: 741, y2: 809 },
    stops: [
      [0, "var(--blade-right-1)"],
      [0.35, "var(--blade-right-2)"],
      [0.68, "var(--blade-right-3)"],
      [1, "var(--blade-right-4)"],
    ],
    side: "M474 982C411 799 556 731 654 707C896 645 1038 506 1001 373C1020 380 1039 395 1046 407C1117 514 1004 625 875 688C686 780 461 842 474 982Z",
    face: "M474 982C485 1056 550 1148 671 1141C829 1124 996 1013 1065 884C1148 731 1131 535 1046 407C1117 514 1004 625 875 688C686 780 461 842 474 982Z",
  },
] as const;

/** The O: three blades round a hub. The blades sit in a group of their own, so CSS can turn them (`.pivot-blades`). */
function Blades({ id }: { id: string }) {
  return (
    <g transform="translate(244 -2) scale(.106 .103) translate(-138 -126)">
      <defs>
        {BLADES.map((b) => (
          <linearGradient key={b.id} id={`${id}-${b.id}`} gradientUnits="userSpaceOnUse" {...b.line}>
            {b.stops.map(([offset, color]) => (
              <stop key={offset} offset={offset} stopColor={color} />
            ))}
          </linearGradient>
        ))}
      </defs>
      <g className="pivot-blades">
        {BLADES.map((b) => (
          <g key={b.id}>
            <path fill={`url(#${id}-${b.id})`} d={b.side} />
            <path d={b.face} />
          </g>
        ))}
      </g>
      <ellipse cx="630" cy="548" rx="102" ry="105" />
    </g>
  );
}

const useGradientId = () => `pivot${useId().replace(/\W/g, "")}`;

/**
 * The mark on its own: the O of the wordmark. `busy` moves it while PIVOT works (globals.css, "The mark at work"): "turn"
 * for a job with room for it, like a capture; "light" for small places, usually through `Working`.
 */
export function PivotMark({
  className,
  busy,
  label,
}: {
  className?: string;
  busy?: "turn" | "light";
  /** Its name for a screen reader, when no words next to it say what is going on. */
  label?: string;
}) {
  const id = useGradientId();
  return (
    <svg
      viewBox="0 0 110 110"
      fill="currentColor"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-busy={busy}
      className={cn("shrink-0 overflow-visible", className)}
    >
      <g transform="translate(-241 5)">
        <Blades id={id} />
      </g>
    </svg>
  );
}

/** The app's one small loading icon, in buttons, toasts and lines of text. Inside a button it takes the icon's size. */
export function Working({ className, label }: { className?: string; label?: string }) {
  return <PivotMark busy="light" className={className} label={label} />;
}

/** The PIVOT wordmark, in currentColor with the metal O. */
export function PivotWordmark({ className }: { className?: string }) {
  const id = useGradientId();
  return (
    <svg viewBox="0 0 455 110" fill="currentColor" aria-hidden className={cn("h-6 w-auto shrink-0", className)}>
      <g transform="translate(3 5)">
        <path d={LETTERS.P} fillRule="evenodd" />
        <path d={LETTERS.I} />
        <path d={LETTERS.V} />
        <Blades id={id} />
        <path d={LETTERS.T} transform="translate(9 0)" />
      </g>
    </svg>
  );
}
