"use client";

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The "you are here" face behind a group of controls: `[data-mark]` fills the group and is clipped to the item whose
 * `data-key` is `current`. A change of item slides it (--t-slow); the first placement and every resize set it in place.
 * Put it first in the group, with `marker` as its class.
 */
export function useMarker(list: RefObject<HTMLElement | null>, current: string | null) {
  const last = useRef<string | null>(null);
  const place = (slide: boolean) => {
    const L = list.current;
    const mark = L?.querySelector<HTMLElement>(":scope > [data-mark]");
    if (!L || !mark || !L.getClientRects().length) return;
    const item = current ? L.querySelector<HTMLElement>(`:scope > [data-key="${CSS.escape(current)}"]`) : null;
    mark.style.transition = slide && !reducedMotion() ? "" : "none";
    mark.style.opacity = item ? "1" : "0";
    if (!item) return;
    const [W, H] = [mark.offsetWidth, mark.offsetHeight];
    const [t, l] = [item.offsetTop, item.offsetLeft];
    mark.style.clipPath = `inset(${t}px ${W - l - item.offsetWidth}px ${H - t - item.offsetHeight}px ${l}px round ${getComputedStyle(item).borderTopLeftRadius})`;
  };

  useLayoutEffect(() => {
    place(!!last.current && !!current && last.current !== current);
    last.current = current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  const placeRef = useRef(place);
  useEffect(() => {
    placeRef.current = place;
  });
  useEffect(() => {
    const L = list.current;
    if (!L) return;
    let size = "";
    // the observer's first call and same-size calls don't move it, so they never cut a slide short
    const ro = new ResizeObserver(() => {
      const next = `${L.offsetWidth}x${L.offsetHeight}`;
      if (next === size) return;
      size = next;
      placeRef.current(false);
    });
    ro.observe(L);
    document.fonts?.ready.then(() => placeRef.current(false));
    return () => ro.disconnect();
  }, [list]);
}

/** The marker's looks; `useMarker` places it. */
export const marker =
  "pointer-events-none absolute inset-0 bg-selected satin opacity-0 transition-[clip-path] duration-(--t-slow) ease-(--ease-arrive)";
