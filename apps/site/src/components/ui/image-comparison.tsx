"use client";

import { motion, animate, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { MiniPage } from "./mini-page";

/** Image Comparison (21st, Motion Primitives): drag between two versions; arrow keys move it too. */
export function ImageComparison({ play }: { play: number }) {
  const box = useRef<HTMLDivElement>(null);
  const raw = useMotionValue(50);
  const reduce = useReducedMotion();
  // Once reached, the handle sweeps across both versions and stops in the middle for your hand.
  // A touch or key press takes over at once.
  const sweep = useRef<{ stop: () => void } | null>(null);
  useEffect(() => {
    raw.set(50);
    if (reduce || !play) return;
    sweep.current = animate(raw, [50, 88, 12, 50], {
      duration: 2.4,
      times: [0, 0.28, 0.72, 1],
      ease: "easeInOut",
      delay: 0.3,
    });
    return () => sweep.current?.stop();
  }, [play, reduce, raw]);
  const pos = useSpring(raw, { stiffness: 320, damping: 32 });
  const clip = useTransform(pos, (p) => `inset(0 0 0 ${p}%)`);
  const left = useTransform(pos, (p) => `${p}%`);
  const [now, setNow] = useState(50);
  useEffect(() => raw.on("change", (v) => setNow(Math.round(v))), [raw]);

  const fromPointer = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    raw.set(Math.min(96, Math.max(4, ((clientX - r.left) / r.width) * 100)));
  };

  return (
    <div
      ref={box}
      className="rounded-card relative aspect-[16/10] w-full touch-pan-y overflow-hidden ring-1 ring-[color:var(--edge)] select-none"
      onPointerDown={(e) => {
        sweep.current?.stop();
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        fromPointer(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.buttons & 1) fromPointer(e.clientX);
      }}
    >
      <MiniPage look="edit" className="absolute inset-0" />
      <motion.div className="absolute inset-0" style={{ clipPath: clip }}>
        <MiniPage look="slate" className="absolute inset-0" />
      </motion.div>
      <span className="absolute top-3 left-3 rounded-full bg-black/70 px-2.5 py-1 font-mono text-[11px] text-white">
        Editorial
      </span>
      <span className="absolute top-3 right-3 rounded-full bg-black/70 px-2.5 py-1 font-mono text-[11px] text-white">
        Slate & Mint
      </span>
      <motion.div className="absolute inset-y-0 w-px bg-white" style={{ left }}>
        <button
          type="button"
          role="slider"
          aria-label="Compare Editorial and Slate & Mint"
          aria-valuemin={4}
          aria-valuemax={96}
          aria-valuenow={now}
          aria-valuetext={`${now}% Slate & Mint`}
          onKeyDown={(e) => {
            sweep.current?.stop();
            if (e.key === "ArrowLeft") raw.set(Math.max(4, raw.get() - 6));
            if (e.key === "ArrowRight") raw.set(Math.min(96, raw.get() + 6));
            if (e.key === "Home") raw.set(4);
            if (e.key === "End") raw.set(96);
            if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) e.preventDefault();
          }}
          className="absolute top-1/2 left-1/2 grid size-10 -translate-1/2 place-items-center rounded-full bg-white font-mono text-sm text-black shadow-lg"
        >
          ‹›
        </button>
      </motion.div>
    </div>
  );
}
