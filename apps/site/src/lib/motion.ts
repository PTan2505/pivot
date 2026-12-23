import { transform, useMotionValueEvent, useScroll, useTransform, type MotionValue } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useIsLg } from "./use-is-lg";

/**
 * Map a scroll value through a range, like useTransform(v, input, output), but computed in JS.
 * framer-motion hands a range-mapped scroll value straight to an accelerated scroll animation,
 * and for these pinned sections that animation reads the wrong progress (callouts faded out while
 * their own value was 1). A function mapping keeps every value on the JS path.
 */
export function useMap(v: MotionValue<number>, input: number[], output: number[]) {
  return useTransform(v, (x) => transform(x, input, output));
}

/**
 * A step's progress: pinned on desktop (0 → 1 while the step holds the screen), flowing on phones and
 * tablets, where the step isn't pinned (0 → 1 as it crosses the screen).
 */
export function useStepProgress(ref: React.RefObject<HTMLElement | null>) {
  const lg = useIsLg();
  const pinned = useScroll({ target: ref, offset: ["start start", "end end"] }).scrollYProgress;
  const flowing = useScroll({ target: ref, offset: ["start 0.8", "end 0.7"] }).scrollYProgress;
  return lg ? pinned : flowing;
}

/* ---------------------------------------------------------------- Played on reach */

/**
 * Motion that plays by itself once its step is reached, instead of following the scroll position.
 * It plays when reached scrolling down, holds its end state when scrolled back up through, and is
 * armed again once the step has gone back below the screen (owner's choice, 2026-12-23).
 *
 * A pinned step counts as reached when its top meets the top of the screen (desktop, or `pinned`
 * on every width); a flowing step (phones and tablets) when its middle passes 65% down the screen, so
 * the demonstration under the heading is in view when it starts.
 */
function useReach(ref: React.RefObject<HTMLElement | null>, onCheck: (r: DOMRect, vh: number) => void) {
  const cb = useRef(onCheck);
  cb.current = onCheck;
  useEffect(() => {
    let raf = 0;
    const check = () => {
      raf = 0;
      if (ref.current) cb.current(ref.current.getBoundingClientRect(), window.innerHeight);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    check();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ref]);
}

/** A play count: 0 while armed (the motion's start state), then 1, 2… each time the step is reached. */
export function usePlayOnReach(ref: React.RefObject<HTMLElement | null>, opts: { pinned?: boolean } = {}) {
  const pinned = useIsLg() || !!opts.pinned;
  const [play, setPlay] = useState(0);
  const armed = useRef(true);
  const count = useRef(0);
  useReach(ref, (r, vh) => {
    if (r.top >= vh) {
      if (!armed.current) {
        armed.current = true;
        setPlay(0);
      }
    } else if (armed.current && (pinned ? r.top <= 2 : r.top + r.height / 2 <= vh * 0.65)) {
      armed.current = false;
      setPlay(++count.current);
    }
  });
  return play;
}

/**
 * For a pinned step that plays several pieces in turn: how many of `marks` (scroll progress, 0–1) have
 * been reached. It only grows while the step is on screen, and returns to 0 once the step is below it.
 */
export function useStagesReached(
  ref: React.RefObject<HTMLElement | null>,
  progress: MotionValue<number>,
  marks: number[],
) {
  const [n, setN] = useState(0);
  const max = useRef(0);
  const update = (p: number) => {
    const k = marks.filter((m) => p >= m).length;
    if (k > max.current) {
      max.current = k;
      setN(k);
    }
  };
  useMotionValueEvent(progress, "change", update);
  useEffect(() => update(progress.get()), []); // eslint-disable-line react-hooks/exhaustive-deps
  useReach(ref, (r, vh) => {
    if (r.top >= vh && max.current > 0) {
      max.current = 0;
      setN(0);
    }
  });
  return n;
}
