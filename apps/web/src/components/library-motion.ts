"use client";

import { gsap } from "gsap";
import { Flip } from "gsap/Flip";
import { useEffect, useLayoutEffect, useRef } from "react";
import { boxOf, eases, reduced, TRAVEL, travelFrom, type Box } from "@/components/picture-motion";

/*
 * Motion of the wall ("Two modes", design session 1b793901, approved 2026-12-29). Each move takes a card from where it
 * was to where it lands, in 260–340ms, and never blocks a click:
 * - M3: opening Tags pushes the wall down; closing lets it back up.
 * - M4: a filter, an order or a view closes the wall up: leaving cards fade, staying cards glide, new ones arrive;
 *   between grid and list each picture travels into its place.
 * Reduced motion: nothing travels, the list crossfades.
 */
gsap.registerPlugin(Flip);

function inView(el: Element) {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight;
}

/** M3: attach `wall` to what sits under the panel; it travels from where it was when `open` changes. */
export function usePush(open: boolean) {
  const wall = useRef<HTMLDivElement>(null);
  const top = useRef<number | null>(null);
  /** Call right before toggling the panel. */
  const capture = () => {
    top.current = wall.current?.getBoundingClientRect().top ?? null;
  };
  useLayoutEffect(() => {
    const el = wall.current;
    const before = top.current;
    top.current = null;
    if (!el || before === null || reduced()) return;
    eases();
    gsap.fromTo(
      el,
      { y: before - el.getBoundingClientRect().top },
      { y: 0, duration: open ? TRAVEL : 0.26, ease: "pivot-arrive", clearProps: "transform", overwrite: true },
    );
  }, [open]);
  return { wall, capture };
}

/**
 * M4, filters and order: attach `grid` to the list and call `capture` right before a change (with a test for which
 * cards stay). A change while cards move starts from where they are.
 */
export function useFilterFlip(items: unknown) {
  const grid = useRef<HTMLDivElement>(null);
  const pending = useRef<Flip.FlipState | null>(null);
  const running = useRef<gsap.core.Animation | null>(null);
  const unblock = useRef(0);
  useEffect(() => () => window.clearTimeout(unblock.current), []);

  const capture = (stays: (id: string) => boolean = () => true) => {
    const root = grid.current;
    if (!root) return;
    eases();
    running.current?.kill();
    const cells = [...root.querySelectorAll<HTMLElement>(":scope > [data-flip-id]")].filter(inView);
    pending.current = Flip.getState(cells);
    root.setAttribute("data-flipping", "");
    // a change that leaves the list as it was never reaches the effect below: the cards take clicks again anyway
    window.clearTimeout(unblock.current);
    unblock.current = window.setTimeout(() => {
      root.removeAttribute("data-flipping");
      if (running.current?.isActive()) return;
      pending.current = null;
      gsap.set(cells, { clearProps: "opacity,transform" });
    }, 1000);
    const leaving = reduced() ? [] : cells.filter((c) => !stays(c.dataset.flipId ?? ""));
    if (leaving.length)
      gsap.to(leaving, { opacity: 0, scale: 0.97, duration: 0.12, ease: "pivot-arrive", overwrite: true });
  };

  useLayoutEffect(() => {
    const root = grid.current;
    const state = pending.current;
    // used once, even when the list it was for never rendered (no results)
    pending.current = null;
    if (!root || !state) return;
    const cells = [...root.querySelectorAll<HTMLElement>(":scope > [data-flip-id]")];
    const done = () => {
      root.removeAttribute("data-flipping");
      gsap.set(cells, { clearProps: "opacity,transform" });
    };
    if (reduced()) {
      done();
      return;
    }
    gsap.set(cells, { opacity: 1, scale: 1 });
    running.current = Flip.from(state, {
      targets: cells.filter(inView),
      duration: TRAVEL,
      ease: "pivot-arrive",
      onEnter: (els) =>
        gsap.fromTo(
          els,
          { opacity: 0, scale: 0.97 },
          { opacity: 1, scale: 1, duration: 0.26, ease: "pivot-arrive", clearProps: "transform,opacity" },
        ),
      onComplete: done,
      onInterrupt: done,
    });
  }, [items]);

  return { grid, capture };
}

/** M4, grid and list: `morph(switchView)` records the pictures, switches, and each travels into its new place. */
export function useViewMorph(view: string) {
  const list = useRef<HTMLDivElement>(null);
  const pending = useRef<{ frames: Map<string, Box>; anchor: { id: string; top: number } | null } | null>(null);
  useLayoutEffect(() => {
    const root = list.current;
    const p = pending.current;
    pending.current = null;
    if (!root || !p) return;
    // keep the first visible item where it was
    const a = p.anchor;
    const el = a && root.querySelector<HTMLElement>(`[data-flip-id="${CSS.escape(a.id)}"]`);
    if (a && el) window.scrollBy(0, el.getBoundingClientRect().top - a.top);
    if (reduced()) return;
    for (const cell of [...root.querySelectorAll<HTMLElement>("[data-flip-id]")].filter(inView)) {
      const box = p.frames.get(cell.dataset.flipId ?? "");
      const frame = cell.querySelector<HTMLElement>("[data-frame]");
      if (box && frame) travelFrom(frame, box);
      gsap.fromTo(
        box && frame ? cell.querySelectorAll("[data-caption]") : cell,
        { opacity: 0 },
        { opacity: 1, duration: 0.18, delay: 0.12, clearProps: "opacity" },
      );
    }
  }, [view]);
  const morph = (switchView: () => void) => {
    const root = list.current;
    if (root) {
      const cells = [...root.querySelectorAll<HTMLElement>("[data-flip-id]")].filter(inView);
      const frames = new Map<string, Box>();
      for (const c of cells) {
        const f = c.querySelector("[data-frame]");
        if (f) frames.set(c.dataset.flipId ?? "", boxOf(f.getBoundingClientRect()));
      }
      const first = cells.find((c) => c.getBoundingClientRect().top > 60);
      pending.current = {
        frames,
        anchor:
          first && window.scrollY > 200
            ? { id: first.dataset.flipId ?? "", top: first.getBoundingClientRect().top }
            : null,
      };
    }
    switchView();
  };
  return { list, morph };
}
