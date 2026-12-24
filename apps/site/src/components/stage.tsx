import { type RefObject, useEffect, useRef, useState } from "react";
import { stage } from "@/page-state";

const html = () => document.documentElement;

/** When the 3D scene has room and may move. index.html asks the same before the first paint. */
const FITS = [
  "(prefers-reduced-motion: no-preference)",
  "(max-aspect-ratio: 9/10), (min-width: 768px) and (min-height: 560px)",
];
const canRun = () => "WebGL2RenderingContext" in window && FITS.every((q) => matchMedia(q).matches);

/**
 * Remembers the step the visitor is reading. When a window turns, the browser has already moved the page by the time
 * the layout is told, so the step is only read while the width stays the same.
 */
function followReader(signal: AbortSignal) {
  const steps = [...document.querySelectorAll<HTMLElement>("main > section")];
  let width = innerWidth;
  let step: HTMLElement | undefined;
  const read = () => {
    if (innerWidth === width) step = steps.findLast((s) => s.getBoundingClientRect().top <= innerHeight * 0.3);
  };
  let settled = 0;
  addEventListener("scroll", read, { passive: true, signal });
  addEventListener(
    "resize",
    () => {
      clearTimeout(settled);
      settled = window.setTimeout(() => {
        width = innerWidth;
        read();
      }, 400);
    },
    { signal },
  );
  read();
  /** Changes the page's layout and brings that step back into view. */
  return (change: () => void) => {
    change();
    if (scrollY > 0) step?.scrollIntoView({ behavior: "instant" });
  };
}

/**
 * The page's background and its 3D objects. three.js loads after the page is readable. When the scene can't run,
 * stops, or has no room (a phone on its side, a very low window), the page shows its still pictures instead.
 */
export function Stage({ page }: { page: RefObject<HTMLDivElement | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // a canvas keeps its first WebGL context, so each start gets a new one
  const [run, setRun] = useState(0);

  const relayout = useRef<(change: () => void) => void>(null);

  // this outlives a stopped scene: turning a phone back brings the scene back
  useEffect(() => {
    const mine = new AbortController();
    relayout.current = followReader(mine.signal);
    const refit = () => {
      if (html().classList.contains("gl") || !canRun()) return;
      relayout.current!(() => html().classList.add("gl"));
      setRun((n) => n + 1);
    };
    for (const q of FITS) matchMedia(q).addEventListener("change", refit, { signal: mine.signal });
    return () => mine.abort();
  }, []);

  useEffect(() => {
    const mine = new AbortController();
    const stop = () => {
      if (mine.signal.aborted) return;
      relayout.current!(() => {
        mine.abort();
        stage.current = null;
        html().classList.remove("gl", "ready");
      });
    };
    const start = async () => {
      const late = setTimeout(stop, 10_000);
      try {
        const { mountStage } = await import("@/scene/stage");
        mine.signal.throwIfAborted();
        stage.current = await mountStage(canvas.current!, page.current!, mine.signal, stop);
        html().classList.add("ready");
      } catch (error) {
        if (mine.signal.aborted) return;
        console.warn("The 3D scene couldn't start; showing stills.", error);
        stop();
      } finally {
        clearTimeout(late);
      }
    };
    if (html().classList.contains("gl")) void start();

    const unfit = () => {
      if (html().classList.contains("gl") && !canRun()) stop();
    };
    for (const q of FITS) matchMedia(q).addEventListener("change", unfit, { signal: mine.signal });
    return () => {
      mine.abort();
      stage.current = null;
    };
  }, [page, run]);

  return (
    <>
      <div className="sky" aria-hidden />
      <div className="stage" aria-hidden key={run}>
        <canvas ref={canvas} />
        {/* the last picture, while the model is rebuilt under it */}
        <canvas />
      </div>
    </>
  );
}
