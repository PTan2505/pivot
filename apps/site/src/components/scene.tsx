import type { CSSProperties, ReactNode } from "react";
import type { Step } from "@/scene/script";
import { cn } from "@/lib/utils";

/**
 * One step of the story. With 3D it is `height` screens tall and its words stay pinned while the object behind
 * them moves; without, it is a plain section with a still picture beside the words.
 */
export function Scene({
  id,
  step,
  height,
  words,
  still,
  className,
  wordsClassName,
  children,
}: {
  id: string;
  step: Step;
  /** In hundredths of the viewport height. */
  height: number;
  words: ReactNode;
  still?: ReactNode;
  className?: string;
  wordsClassName?: string;
  children?: ReactNode;
}) {
  return (
    <section id={id} data-scene={step} style={{ "--scene": `${height}svh` } as CSSProperties} className="scene">
      <div
        className={cn(
          "gutter flat:wide:grid-cols-[5fr_7fr] grid items-center gap-10 pt-[110px] pb-[60px]",
          "gl:pointer-events-none gl:sticky gl:top-0 gl:h-svh gl:pt-24 gl:pb-12 gl:tall:items-start gl:tall:pt-[88px] gl:tall:pb-5",
          className,
        )}
      >
        <div
          data-words
          className={cn("gl:pointer-events-auto gl:wide:max-w-[33vw] gl:will-change-[opacity]", wordsClassName)}
        >
          {words}
        </div>
        {still}
      </div>
      {children}
    </section>
  );
}

export const Title = ({ children }: { children: ReactNode }) => <h2 className="display h2">{children}</h2>;

export const Lead = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cn("lead text-ink2 tall:mt-3 mt-5 max-w-[38ch]", className)}>{children}</p>
);

/** A line that fades in anew when its text changes, and is read out. */
export const Live = ({ children, className }: { children: string; className?: string }) => (
  <p aria-live="polite" className={className}>
    <span key={children} className="fresh">
      {children}
    </span>
  </p>
);

/** The line that says what a press did. */
export const Said = ({ children }: { children: string }) => (
  <Live className="text-acc-text tall:mt-2.5 tall:text-[15px] flat:hidden mt-[18px] max-w-[36ch] leading-[1.45]">
    {children}
  </Live>
);

/** The step's object as a picture, for a page without 3D. Lazy, so the 3D page never downloads it. */
export function Still({ dark, light, alt }: { dark: string; light: string; alt: string }) {
  return (
    <div className="gl:hidden">
      <img src={dark} alt={alt} loading="lazy" className="still-dark w-full" />
      <img src={light} alt={alt} loading="lazy" className="still-light w-full" />
    </div>
  );
}
