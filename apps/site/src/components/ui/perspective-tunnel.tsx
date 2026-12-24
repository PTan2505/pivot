"use client";

import { motion, useMotionValue, useSpring, useTransform, type MotionValue } from "framer-motion";
import { useEffect, useState } from "react";
import { REFS } from "@/refs";
import { cn } from "@/lib/utils";
import { useMap } from "@/lib/motion";

/* Perspective Tunnel Hero (21st, pasted by the owner), changed for this page: page scroll drives the
   flight (no wheel capture), local sample pages, the page's colours, the four picks ringed in the accent. */

const CARDS = REFS.map((item, i) => {
  const golden = i * 137.5 * (Math.PI / 180);
  return {
    item,
    index: i,
    cos: Math.cos(golden),
    sin: Math.sin(golden),
    rx: 0.34 + (i % 3) * 0.07,
    ry: 0.3 + (i % 2) * 0.08,
    rot: (i % 2 === 0 ? 1 : -1) * (3 + (i % 5) * 2),
  };
});

const SPRING = { stiffness: 60, damping: 25, mass: 0.5 };

type Stage = { width: number; height: number; mobile: boolean };

function usePointer() {
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const x = useSpring(rx, SPRING);
  const y = useSpring(ry, SPRING);
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const on = (e: PointerEvent) => {
      rx.set((e.clientX / window.innerWidth - 0.5) * 2);
      ry.set((e.clientY / window.innerHeight - 0.5) * 2);
    };
    window.addEventListener("pointermove", on, { passive: true });
    return () => window.removeEventListener("pointermove", on);
  }, [rx, ry]);
  return { x, y };
}

function Card({
  card,
  progress,
  pointer,
  stage,
}: {
  card: (typeof CARDS)[number];
  progress: MotionValue<number>;
  pointer: { x: MotionValue<number>; y: MotionValue<number> };
  stage: Stage;
}) {
  const span = 0.5;
  const start = (card.index / CARDS.length) * (1 - span);
  const local = useMap(progress, [start, start + span], [0, 1]);
  const z = useMap(local, [0, 1], stage.mobile ? [-1200, 350] : [-1700, 500]);
  const opacity = useMap(local, [0, 0.18, 0.82, 0.98], [0, 1, 1, 0]);
  const width = stage.mobile
    ? Math.max(150, Math.min(220, stage.width * 0.46))
    : Math.max(220, Math.min(340, stage.width * 0.22));
  const bx = card.cos * stage.width * card.rx;
  const by = card.sin * stage.height * card.ry;
  const pan = stage.mobile ? 18 : 45;
  const transform = useTransform([z, pointer.x, pointer.y], ([cz, px, py]: number[]) => {
    return `translate3d(calc(-50% + ${bx - px * pan}px), calc(-50% + ${by - py * pan}px), ${cz}px) rotateZ(${card.rot}deg)`;
  });
  const { item } = card;
  return (
    <motion.figure
      style={{ width, transform, opacity, zIndex: card.index + 1 }}
      className="absolute top-1/2 left-1/2 m-0 will-change-transform"
    >
      <div
        className={cn(
          "bg-surface relative overflow-hidden rounded-[14px] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.8)]",
          item.picked ? "ring-acc ring-2" : "ring-1 ring-[color:var(--edge)]",
        )}
      >
        <img
          src={item.src}
          alt=""
          width={872}
          height={545}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="aspect-[16/10] w-full object-cover"
        />
        <figcaption className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/80 to-transparent px-3 pt-6 pb-2 font-mono text-[11px] tracking-wide text-white/95">
          <span>{item.title}</span>
          {item.picked && <span className="bg-acc text-on-acc rounded-full px-2 py-0.5">Picked</span>}
        </figcaption>
      </div>
    </motion.figure>
  );
}

export function PerspectiveTunnel({ progress }: { progress: MotionValue<number> }) {
  const [stage, setStage] = useState<Stage>({ width: 1440, height: 900, mobile: false });
  useEffect(() => {
    const on = () =>
      setStage({ width: window.innerWidth, height: window.innerHeight, mobile: window.innerWidth < 768 });
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  const smooth = useSpring(progress, { stiffness: 80, damping: 30, restDelta: 0.0001 });
  const pointer = usePointer();

  return (
    <div
      aria-hidden
      className="absolute inset-0 overflow-hidden"
      style={{ perspective: stage.mobile ? "900px" : "1200px", transformStyle: "preserve-3d" }}
    >
      <div className="pointer-events-none absolute top-1/2 left-1/2 size-[48vmin] -translate-1/2 rounded-full border border-[color:color-mix(in_oklab,var(--acc)_22%,transparent)]" />
      <div className="border-edge pointer-events-none absolute top-1/2 left-1/2 size-[76vmin] -translate-1/2 rounded-full border border-dashed" />
      <div className="absolute inset-0" style={{ transformStyle: "preserve-3d" }}>
        {CARDS.map((c) => (
          <Card key={c.item.title} card={c} progress={smooth} pointer={pointer} stage={stage} />
        ))}
      </div>
    </div>
  );
}

/** The same twelve pages as a still grid, for reduced motion and no JavaScript. */
export function RefGrid() {
  return (
    <ul className="nojs-only grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {REFS.map((r) => (
        <li
          key={r.title}
          className={cn(
            "bg-surface overflow-hidden rounded-[12px]",
            r.picked ? "ring-acc ring-2" : "ring-1 ring-[color:var(--edge)]",
          )}
        >
          <img
            src={r.src}
            alt={`${r.title}, a sample ${r.kind.toLowerCase()} page`}
            width={872}
            height={545}
            loading="lazy"
            decoding="async"
            className="aspect-[16/10] w-full object-cover"
          />
          <p className="text-ink2 flex justify-between px-3 py-2 font-mono text-[11px]">
            {r.title}
            {r.picked && <span className="text-acc-text">Picked</span>}
          </p>
        </li>
      ))}
    </ul>
  );
}
