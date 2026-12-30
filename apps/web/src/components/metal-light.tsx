"use client";

import { useEffect, useRef } from "react";

/** The parts that are metal (globals.css, "Metal"): each gets the light's place in its own coordinates. */
const METAL = ".bg-key, .mode-key, .satin, .plate, .bar-metal, .edge-light, .pic-edge, .overlay-panel, .dialog-panel";
/** How far from a part the light still catches its edge. */
const REACH = 260;

/**
 * The light on the metal. It follows the cursor with a little weight, and every part near it catches it: one listener
 * and one frame loop for the whole app, which stops as soon as the light rests. Only the parts within reach are
 * written to. Without a mouse, or with reduced motion, the metal keeps its still finish.
 */
export function MetalLight() {
  const pool = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const able = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    const to = { x: 0, y: 0, on: 0 };
    const at = { x: 0, y: 0, on: 0 };
    // held as animations, not inline styles: React may not have hydrated a part yet, and would find its HTML changed
    const lit = new Map<HTMLElement, Animation>();
    let frame = 0;

    const paint = () => {
      const near: [HTMLElement, number, number][] = [];
      if (at.on > 0)
        for (const el of document.querySelectorAll<HTMLElement>(METAL)) {
          const r = el.getBoundingClientRect();
          if (!r.width || at.x < r.left - REACH || at.x > r.right + REACH) continue;
          if (at.y < r.top - REACH || at.y > r.bottom + REACH) continue;
          near.push([el, at.x - r.left, at.y - r.top]);
        }
      const now = new Set<HTMLElement>();
      for (const [el, x, y] of near) {
        const light = { "--mx": `${x.toFixed(1)}px`, "--my": `${y.toFixed(1)}px`, "--glint": at.on.toFixed(3) };
        const held = lit.get(el);
        if (held) (held.effect as KeyframeEffect).setKeyframes([light, light]);
        else lit.set(el, el.animate([light, light], { duration: 0, fill: "forwards" }));
        now.add(el);
      }
      for (const [el, held] of lit)
        if (!now.has(el)) {
          held.cancel();
          lit.delete(el);
        }
      if (pool.current) {
        pool.current.style.transform = `translate3d(${at.x}px, ${at.y}px, 0)`;
        pool.current.style.opacity = String(at.on);
      }
    };

    const step = () => {
      at.x += (to.x - at.x) * 0.22;
      at.y += (to.y - at.y) * 0.22;
      at.on += (to.on - at.on) * 0.14;
      const still = Math.abs(to.x - at.x) + Math.abs(to.y - at.y) < 0.4 && Math.abs(to.on - at.on) < 0.01;
      if (still) Object.assign(at, to);
      paint();
      frame = still ? 0 : requestAnimationFrame(step);
    };
    const wake = () => {
      frame ||= requestAnimationFrame(step);
    };
    const move = (e: PointerEvent) => {
      if (!able.matches || e.pointerType !== "mouse") return;
      // the first light comes on where the cursor is, it doesn't fly in from a corner
      if (!at.on) Object.assign(at, { x: e.clientX, y: e.clientY });
      Object.assign(to, { x: e.clientX, y: e.clientY, on: 1 });
      wake();
    };
    const leave = () => {
      to.on = 0;
      wake();
    };
    const scroll = () => {
      if (at.on) wake();
    };
    addEventListener("pointermove", move, { passive: true });
    addEventListener("scroll", scroll, { passive: true, capture: true });
    document.documentElement.addEventListener("pointerleave", leave);
    able.addEventListener("change", leave);
    return () => {
      cancelAnimationFrame(frame);
      for (const held of lit.values()) held.cancel();
      removeEventListener("pointermove", move);
      removeEventListener("scroll", scroll, { capture: true });
      document.documentElement.removeEventListener("pointerleave", leave);
      able.removeEventListener("change", leave);
    };
  }, []);
  return (
    <div aria-hidden className="metal-ground">
      <div ref={pool} />
    </div>
  );
}
