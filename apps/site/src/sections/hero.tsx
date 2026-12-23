"use client";

import { motion, useInView, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { ArrowDown, Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MiniPage } from "@/components/ui/mini-page";
import { PromptBox } from "@/components/ui/prompt-box";
import { cn } from "@/lib/utils";
import { PICKS, REFS } from "@/refs";
import type { Look } from "@/steps";
import { useMap } from "@/lib/motion";

/** With reduced motion, entrances start at their end state (framer-motion would still fade them). */
function useEntrance<T>(from: T): T | false {
  return useReducedMotion() ? false : from;
}

export const wrap = "mx-auto w-full max-w-[1320px] px-[clamp(20px,3.4vw,48px)]";

const HEAD = "Design the UI before Claude Code builds it.";
const LEAD =
  "PIVOT gives Claude Code a design process: real references, a brief, versions you approve, then a checked build.";

/** The headline, word by word: each word rises out of a blur. */
function Headline({ className, delay = 0.15 }: { className?: string; delay?: number }) {
  const from = useEntrance({ y: "70%", opacity: 0, filter: "blur(10px)" });
  return (
    <h1 className={cn("display h1", className)}>
      {HEAD.split(" ").map((w, i) => (
        <span key={i} className="inline-block overflow-hidden pb-[0.08em] align-bottom">
          <motion.span
            data-rest
            className="inline-block"
            initial={from}
            animate={{ y: "0%", opacity: 1, filter: "blur(0px)" }}
            transition={{ delay: delay + i * 0.07, type: "spring", stiffness: 140, damping: 20 }}
          >
            {w}&nbsp;
          </motion.span>
        </span>
      ))}
    </h1>
  );
}

function Ctas({ center }: { center?: boolean }) {
  const from = useEntrance({ opacity: 0, y: 12 });
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText("npx pivot-studio");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      location.hash = "install";
    }
  };
  return (
    <motion.div
      data-rest
      initial={from}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.9, duration: 0.6 }}
      className={cn("mt-8 flex flex-wrap items-center gap-4", center && "justify-center")}
    >
      <button
        type="button"
        onClick={copy}
        aria-label="Copy the install command: npx pivot-studio"
        className="rounded-pill bg-acc text-on-acc inline-flex items-center gap-2 px-5 py-3 font-mono text-[15px] font-medium transition-transform active:scale-[0.97]"
      >
        npx pivot-studio
        {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
      </button>
      <span role="status" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
      <a href="#options" className="text-ink2 hover:text-ink inline-flex items-center gap-2 text-[15px]">
        Watch it design this page <ArrowDown aria-hidden className="size-4" />
      </a>
    </motion.div>
  );
}

/* ---------------------------------------------------------------- Reference wall */

function WallRow({ items, dir, speed, paused }: { items: typeof REFS; dir: 1 | -1; speed: number; paused: boolean }) {
  const loop = [...items, ...items];
  return (
    <div
      className="flex w-max gap-4"
      style={{
        animation: `marquee ${speed}s linear infinite`,
        animationDirection: dir === 1 ? "normal" : "reverse",
        animationPlayState: paused ? "paused" : "running",
      }}
    >
      {loop.map((r, i) => (
        <img
          key={i}
          src={r.src}
          alt=""
          width={872}
          height={545}
          decoding="async"
          className={cn(
            "aspect-[16/10] w-[300px] shrink-0 rounded-[12px] object-cover md:w-[380px]",
            r.picked ? "ring-acc ring-2" : "ring-1 ring-white/10",
          )}
        />
      ))}
    </div>
  );
}

export function HeroWall() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const reduce = useReducedMotion();
  const tilt = useMap(scrollYProgress, [0, 1], reduce ? [32, 32] : [32, 8]);
  const wallScale = useMap(scrollYProgress, [0, 1], reduce ? [1, 1] : [1, 1.35]);
  const wallOpacity = useMap(scrollYProgress, [0, 0.8], reduce ? [0.55, 0.55] : [0.55, 0.15]);
  const rise = useEntrance({ opacity: 0, y: 12 });
  const riseMore = useEntrance({ opacity: 0, y: 24 });
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 60, damping: 22 });
  const sy = useSpring(py, { stiffness: 60, damping: 22 });
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const on = (e: PointerEvent) => {
      px.set((e.clientX / innerWidth - 0.5) * -40);
      py.set((e.clientY / innerHeight - 0.5) * -24);
    };
    window.addEventListener("pointermove", on, { passive: true });
    return () => window.removeEventListener("pointermove", on);
  }, [px, py]);
  const rows = [REFS.slice(0, 4), REFS.slice(4, 8), REFS.slice(8, 12)];
  // The wall is decoration and only runs with JavaScript: it is left out of the prerendered HTML.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // The marquee stops once the hero is off screen.
  const inView = useInView(ref, { margin: "0px 0px 0px 0px" });

  return (
    <section id="ask" ref={ref} className="relative flex min-h-[112svh] items-center overflow-hidden pt-28 pb-24">
      <div aria-hidden className="motion-only js-only absolute inset-0 [perspective:1400px]">
        <motion.div
          data-part="wall"
          style={{ rotateX: tilt, rotateZ: -10, scale: wallScale, opacity: wallOpacity, x: sx, y: sy }}
          className="absolute top-1/2 left-1/2 flex w-[220vw] -translate-1/2 flex-col gap-4"
        >
          {mounted &&
            rows.map((r, i) => <WallRow key={i} items={r} dir={i % 2 ? -1 : 1} speed={60 + i * 12} paused={!inView} />)}
        </motion.div>
      </div>
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 60% 55% at 50% 50%, var(--bg) 30%, color-mix(in oklab, var(--bg) 60%, transparent) 70%, transparent)",
        }}
      />
      <div className={cn(wrap, "relative text-center")}>
        <Headline className="mx-auto max-w-[13ch]" />
        <motion.p
          data-rest
          initial={rise}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.75, duration: 0.6 }}
          className="text-ink2 mx-auto mt-6 max-w-[52ch] text-lg leading-relaxed sm:text-xl"
        >
          {LEAD}
        </motion.p>
        <motion.div
          data-rest
          initial={riseMore}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1, duration: 0.7 }}
          className="mx-auto mt-10 max-w-[640px] text-left"
        >
          <PromptBox progress={scrollYProgress} />
        </motion.div>
        <Ctas center />
      </div>
    </section>
  );
}
