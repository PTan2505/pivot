import { cn } from "@/lib/utils";

/**
 * A mockup drawn at its real width and scaled down to fit its box (never up), so its breakpoints, `vh` sizes and type
 * are the ones a browser would show at that width. The scale is CSS: 100cqw over the page's width, as a number. The
 * page is served sandboxed: no scripts, no other hosts, no access to the app. Give the box its size with `className`.
 */
export function MockupFrame({
  id,
  title,
  width,
  run = 0,
  still = false,
  className,
}: {
  /** The mockup version's id. */
  id: string;
  title: string;
  /** The width its page is laid out at, in px. */
  width: number;
  /** A new number loads a fresh document: Replay restarts its motion with nothing left from the last run. */
  run?: number;
  /** A picture of it: it takes no clicks, no scrolling and no focus. */
  still?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("[container-type:size] edge-light overflow-hidden rounded-2xl plate", className)}>
      <iframe
        key={`${id}:${run}`}
        src={`/api/design/mockups/${id}`}
        title={title}
        sandbox=""
        loading="lazy"
        referrerPolicy="no-referrer"
        inert={still}
        tabIndex={still ? -1 : undefined}
        className={cn("block origin-top-left border-0 bg-white", still && "pointer-events-none")}
        style={
          {
            "--page": `${width}px`,
            "--fit": "min(1, tan(atan2(100cqw, var(--page))))",
            width: "var(--page)",
            height: "calc(100cqh / var(--fit))",
            scale: "var(--fit)",
          } as React.CSSProperties
        }
      />
    </div>
  );
}
