"use client";

import {
  animate,
  motion,
  transform,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { MiniPage } from "@/components/ui/mini-page";
import { ScrollWordReveal } from "@/components/ui/scroll-word-reveal";
import { cn } from "@/lib/utils";
import { PICKS } from "@/refs";
import { wrap } from "./hero";
import { useMap, useStagesReached } from "@/lib/motion";
import { useIsLg } from "@/lib/use-is-lg";

const LEAD =
  "Goal, type, copy and motion are written down before anything is styled. Every version follows the same brief.";

/* ---------------------------------------------------------------- Act A: the blueprint */

/** Each brief line is written in beside the page, a leader line draws to the part it decides,
 *  and that part of the wireframe turns into the finished page. */
const NOTES = [
  { k: "Goal", v: "A developer sees PIVOT design this page, then installs it.", side: "l", y: 2, at: { x: 40, y: 34 } },
  { k: "Type", v: "Geist 500, tracking −4.5%. Geist Mono for UI.", side: "l", y: 40, at: { x: 9, y: 26 } },
  {
    k: "Look",
    v: "Slate & Mint: cool slate, one mint action, light and dark.",
    side: "l",
    y: 76,
    at: { x: 15, y: 87 },
  },
  { k: "References", v: "Halden, Orbit, Kōen and Fern.", side: "r", y: 2, at: { x: 92, y: -6 } },
  { k: "Copy", v: "One idea per screen. Plain verbs. PIVOT’s own nouns.", side: "r", y: 52, at: { x: 52, y: 64 } },
] as const;
type Note = (typeof NOTES)[number];

/* Each note plays by itself once the scroll reaches it, over its own 0 → 1 (NOTE_SECONDS): the callout
 * slides in (0–0.2), its leader draws (0.12–0.45), the dot lands (0.4–0.55) and the wireframe
 * dissolves around that point (0.45–1). */
const NOTE_SECONDS = 1.8;

function Callout({ n, local }: { n: Note; local: MotionValue<number> }) {
  const opacity = useMap(local, [0, 0.2], [0, 1]);
  const x = useMap(local, [0, 0.2], [n.side === "l" ? -20 : 20, 0]);
  return (
    <motion.div
      data-rest
      data-part="brief-callout"
      style={{
        opacity,
        x,
        top: `${n.y}%`,
        ...(n.side === "l" ? { right: "calc(100% + 32px)" } : { left: "calc(100% + 32px)" }),
      }}
      className="bg-raised absolute z-10 w-[190px] rounded-xl p-3.5 shadow-[0_20px_40px_-20px_rgb(0_0_0/0.8)] xl:w-[220px]"
    >
      <p className="text-acc-text font-mono text-[11px]">{n.k}</p>
      <p className="text-ink mt-1 text-sm leading-snug">{n.v}</p>
    </motion.div>
  );
}

function Leader({ n, local, w }: { n: Note; local: MotionValue<number>; w: number }) {
  const len = useMap(local, [0.12, 0.45], [0, 1]);
  const h = w * 0.625;
  const fx = n.side === "l" ? -32 : w + 32;
  const fy = ((n.y + 5) / 100) * h;
  const tx = (n.at.x / 100) * w;
  const ty = (n.at.y / 100) * h;
  const mx = (fx + tx) / 2;
  return (
    <motion.path
      d={`M ${fx} ${fy} C ${mx} ${fy}, ${mx} ${ty}, ${tx} ${ty}`}
      fill="none"
      stroke="var(--acc)"
      strokeWidth={1.25}
      style={{ pathLength: len }}
    />
  );
}

function Dot({ n, local }: { n: Note; local: MotionValue<number> }) {
  const scale = useMap(local, [0.4, 0.47, 0.55], [0, 1.6, 1]);
  return (
    <motion.span
      style={{ scale, left: `${n.at.x}%`, top: `${n.at.y}%` }}
      className="motion-only bg-acc absolute z-10 -mt-1.5 -ml-1.5 size-3 rounded-full shadow-[0_0_0_4px_color-mix(in_oklab,var(--acc)_25%,transparent)]"
    />
  );
}

/** The page starts as a wireframe. Each brief line, once its leader lands, dissolves the wireframe
 *  in a circle around the point it decides, until the whole page shows through. */
function WireOverlay({ locals, w }: { locals: MotionValue<number>[]; w: number }) {
  const h = w * 0.625;
  const radii = locals.map((l) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useMap(l, [0.45, 1], [0, w * 0.42]),
  );
  const mask = useTransform(radii, (rs: number[]) =>
    NOTES.map((n, i) => {
      const r = rs[i];
      const x = (n.at.x / 100) * w;
      const y = (Math.max(0, n.at.y) / 100) * h;
      return `radial-gradient(circle at ${x}px ${y}px, transparent ${r}px, #000 ${r + 24}px)`;
    }).join(", "),
  );
  const opacity = useMap(locals[locals.length - 1], [0.85, 1], [1, 0]);
  return (
    <motion.div
      aria-hidden
      data-rest
      style={{
        WebkitMaskImage: mask,
        maskImage: mask,
        maskComposite: "intersect",
        WebkitMaskComposite: "source-in",
        opacity,
      }}
      className="motion-only js-only bg-surface absolute inset-0 overflow-hidden rounded-[12px]"
    >
      <div className="absolute inset-0 [background-image:linear-gradient(var(--edge)_1px,transparent_1px),linear-gradient(90deg,var(--edge)_1px,transparent_1px)] [background-size:24px_24px] opacity-60" />
      <div className="absolute top-[4%] right-[4%] left-[5%] flex items-center justify-between">
        <span className="h-[10px] w-[12%] rounded-sm border border-dashed border-[color:var(--acc)]/60" />
        <span className="h-[14px] w-[30%] rounded-full border border-dashed border-[color:var(--acc)]/60" />
      </div>
      {[
        ["16%", "74%"],
        ["27%", "68%"],
        ["38%", "58%"],
      ].map(([top, width]) => (
        <span
          key={top}
          style={{ top, width }}
          className="bg-raised/60 absolute left-[5%] h-[9%] rounded-md border border-dashed border-[color:var(--acc)]/60"
        />
      ))}
      <span className="absolute top-[52%] left-[5%] h-[4%] w-[58%] rounded border border-dashed border-[color:var(--acc)]/50" />
      <span className="absolute top-[58%] left-[5%] h-[4%] w-[46%] rounded border border-dashed border-[color:var(--acc)]/50" />
      <span className="absolute bottom-[8%] left-[5%] h-[9%] w-[22%] rounded-full border border-dashed border-[color:var(--acc)]/70" />
      <span className="text-muted absolute top-[17%] right-[6%] font-mono text-[11px]">H1 · type?</span>
      <span className="text-muted absolute top-[52%] right-[6%] font-mono text-[11px]">lead · copy?</span>
      <span className="text-muted absolute right-[6%] bottom-[10%] font-mono text-[11px]">CTA · look?</span>
    </motion.div>
  );
}

/* ---------------------------------------------------------------- Act B: the bento tiles */

const SCATTER = [
  { x: -320, y: 40, r: -12 },
  { x: 300, y: 60, r: 9 },
  { x: 320, y: 40, r: 14 },
  { x: -300, y: 120, r: 10 },
  { x: 40, y: 260, r: -8 },
  { x: 260, y: 220, r: -14 },
];

function Tile({
  i,
  progress,
  className,
  children,
}: {
  i: number;
  progress: MotionValue<number>;
  className?: string;
  children: React.ReactNode;
}) {
  const a = 0.04 + i * 0.06;
  const s = SCATTER[i];
  const x = useMap(progress, [a, a + 0.3], [s.x, 0]);
  const y = useMap(progress, [a, a + 0.3], [s.y, 0]);
  const rotate = useMap(progress, [a, a + 0.3], [s.r, 0]);
  const opacity = useMap(progress, [a, a + 0.12], [0, 1]);
  const scale = useMap(progress, [a, a + 0.3], [0.8, 1]);
  return (
    <motion.div
      data-rest
      data-part="brief-tile"
      style={{ x, y, rotate, opacity, scale }}
      className={cn("rounded-card bg-surface relative overflow-hidden p-5", className)}
    >
      {children}
    </motion.div>
  );
}

function TypeSpecimen({ progress, small }: { progress: MotionValue<number>; small?: boolean }) {
  const reduce = useReducedMotion();
  const wght = useMap(progress, [0.3, 0.9], reduce ? [500, 500] : [200, 800]);
  const fv = useTransform(wght, (w) => `"wght" ${Math.round(w)}`);
  const [w, setW] = useState(200);
  useMotionValueEvent(wght, "change", (v) => setW(Math.round(v / 10) * 10));
  useEffect(() => setW(Math.round(wght.get() / 10) * 10), [wght]);
  return (
    <>
      <p className="text-acc-text font-mono text-[11px]">Type</p>
      <motion.p
        style={{ fontVariationSettings: fv }}
        className={cn(
          "mt-2 font-sans leading-none tracking-[-0.05em]",
          small ? "text-[clamp(52px,4.6vw,76px)]" : "text-[clamp(72px,8vw,128px)]",
        )}
      >
        Aa
      </motion.p>
      <p className="text-ink2 mt-3 flex justify-between font-mono text-xs">
        <span>Geist · Geist Mono</span>
        <span className="tabular-nums">{w}</span>
      </p>
    </>
  );
}

function MotionCurve({ progress }: { progress: MotionValue<number> }) {
  const reduce = useReducedMotion();
  const len = useMap(progress, [0.35, 0.8], reduce ? [1, 1] : [0, 1]);
  const cx = useTransform(len, (t) => 8 + t * 84);
  const cy = useTransform(len, (t) => 52 - (1 - Math.pow(1 - t, 3)) * 44);
  return (
    <>
      <p className="text-acc-text font-mono text-[11px]">Motion</p>
      <svg viewBox="0 0 100 60" className="mt-3 h-[120px] w-auto max-w-full">
        <path d="M 8 52 L 92 52 M 8 52 L 8 6" stroke="var(--edge)" strokeWidth="0.6" fill="none" />
        <path className="nojs-only" d="M 8 52 C 30 12, 50 8, 92 8" stroke="var(--acc)" strokeWidth="1.4" fill="none" />
        <motion.path
          d="M 8 52 C 30 12, 50 8, 92 8"
          stroke="var(--acc)"
          strokeWidth="1.4"
          fill="none"
          style={{ pathLength: len }}
        />
        <motion.circle r="2.2" fill="var(--ink)" style={{ cx, cy }} />
      </svg>
      <p className="text-ink2 mt-2 font-mono text-xs">Advanced · scroll-driven · springs</p>
    </>
  );
}

/* ---------------------------------------------------------------- The step */

/**
 * Round 16, version 2 with the owner's note "merge the 'A brief comes first.' section's motion to
 * this version" (answer: both combined). One pinned step in two acts, each played by itself once
 * the scroll reaches it (owner's choice, 2026-12-23):
 *   A  the Blueprint: this page's hero as a wireframe, centred; each of the five brief lines, at its
 *      own scroll mark, slides in, draws its leader and dissolves the wireframe around its point.
 *   B  at the last mark the callouts leave, the page slides into its bento slot, and the six brief
 *      tiles fly in around it and lock into the grid.
 * Phones and tablets skip act A: the bento assembles once the step is reached, unpinned.
 * Reduced motion and no JS show the end state: the page in its slot, every tile in place.
 */
export function BriefCombined() {
  const ref = useRef<HTMLElement>(null);
  const stick = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const pinned = useScroll({ target: ref, offset: ["start start", "end end"] }).scrollYProgress;
  const flowing = useScroll({ target: ref, offset: ["start 0.85", "end 0.75"] }).scrollYProgress;
  const lg = useIsLg();
  const p = lg ? pinned : flowing;

  const reduce = useReducedMotion();
  const lead = useMap(p, [0, 0.08], [0, 1]);

  // Played on reach (owner's choice, 2026-12-23): on desktop each brief note plays by itself when the
  // scroll reaches its mark, then the bento assembles at the last mark; on phones and tablets (no act A)
  // the bento assembles once the step is reached. Both hold when scrolled back, and replay from the top.
  const stage = useStagesReached(ref, p, lg ? [0.04, 0.12, 0.2, 0.28, 0.36, 0.54] : [0.12]);
  const notesOn = lg ? Math.min(stage, NOTES.length) : 0;
  const bentoOn = lg ? stage > NOTES.length : stage > 0;
  /* eslint-disable react-hooks/rules-of-hooks */
  const locals = NOTES.map(() => useMotionValue(0));
  /* eslint-enable react-hooks/rules-of-hooks */
  const actB = useMotionValue(0);
  useEffect(() => {
    locals.forEach((l, i) => {
      if (i < notesOn) {
        if (l.get() === 0) animate(l, 1, { duration: NOTE_SECONDS, ease: "linear" });
      } else {
        l.stop();
        l.set(0);
      }
    });
  }, [notesOn]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (reduce) {
      actB.set(1);
      return;
    }
    if (bentoOn) {
      const c = animate(actB, 1, { duration: 2.2, ease: [0.22, 1, 0.36, 1] });
      return () => c.stop();
    }
    actB.set(0);
  }, [bentoOn, reduce, actB]);
  const calloutsOut = useMap(actB, [0, 0.12], [1, 0]);

  // Where the page sits in act A (centred under the heading), as an offset from its bento slot.
  const [w, setW] = useState(600);
  const dx = useMotionValue(0);
  const dy = useMotionValue(0);
  useEffect(() => {
    const measure = () => {
      if (!stick.current || !grid.current || !slot.current) return;
      const s = stick.current.getBoundingClientRect();
      const g = grid.current.getBoundingClientRect();
      const o = slot.current.getBoundingClientRect();
      setW(o.width);
      dx.set(s.left + s.width / 2 - (o.left + o.width / 2));
      dy.set(g.top + g.height / 2 - (o.top + o.height / 2));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [dx, dy, lg]);
  const slide = useMap(actB, [0, 0.3], [1, 0]);
  const x = useTransform([slide, dx], ([k, d]: number[]) => (lg ? k * d : 0));
  const y = useTransform([slide, dy], ([k, d]: number[]) => (lg ? k * d : 0));
  const done = useTransform(
    [locals[NOTES.length - 1], actB],
    ([l, b]: number[]) => transform(l, [0.85, 1], [0, 1]) * transform(b, [0, 0.1], [1, 0]),
  );

  return (
    <section id="brief" ref={ref} className="track relative lg:h-[340vh]">
      {/* Scroll marks for the motion check (motion-qa scrolls until a mark reaches mid-screen): act A, act B. */}
      <span aria-hidden data-qa="brief-act-a" className="pointer-events-none absolute top-[30%] left-0 size-px" />
      <span aria-hidden data-qa="brief-act-b" className="pointer-events-none absolute top-[75%] left-0 size-px" />
      <div
        ref={stick}
        className="stick top-0 flex items-center overflow-hidden py-24 lg:sticky lg:h-svh lg:pt-24 lg:pb-10"
      >
        <div className={cn(wrap)}>
          <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
            <h2 className="display h2 max-w-[14ch] lg:col-span-6">A brief comes first.</h2>
            <div className="lg:col-span-5 lg:col-start-8">
              <ScrollWordReveal
                className="text-ink max-w-[36ch] text-[clamp(18px,1.6vw,22px)] leading-[1.35]"
                text={LEAD}
                progress={lg ? lead : undefined}
              />
            </div>
          </div>

          <div ref={grid} className="mt-10 grid auto-rows-[minmax(130px,auto)] grid-cols-2 gap-3 md:grid-cols-12">
            <div ref={slot} className="relative z-20 col-span-2 md:col-span-12 lg:col-span-6 lg:row-span-2">
              <motion.div data-rest style={{ x, y }} className="relative">
                <MiniPage look="slate" className="aspect-[16/10] rounded-[12px] ring-1 ring-[color:var(--edge)]" />
                {lg && (
                  <>
                    <WireOverlay locals={locals} w={w} />
                    <motion.div style={{ opacity: calloutsOut }} className="motion-only js-only">
                      <div className="absolute -top-10 right-0 flex -space-x-4">
                        {PICKS.map((pk, i) => (
                          <img
                            key={pk.title}
                            src={pk.src}
                            loading="lazy"
                            decoding="async"
                            alt=""
                            className="h-10 w-16 rounded-md object-cover ring-2 ring-[color:var(--bg)]"
                            style={{ rotate: `${(i - 1.5) * 5}deg` }}
                          />
                        ))}
                      </div>
                      <svg
                        viewBox={`0 0 ${w} ${w * 0.625}`}
                        className="pointer-events-none absolute inset-0 size-full overflow-visible"
                      >
                        {NOTES.map((n, i) => (
                          <Leader key={n.k} n={n} local={locals[i]} w={w} />
                        ))}
                      </svg>
                      {NOTES.map((n, i) => (
                        <Dot key={n.k} n={n} local={locals[i]} />
                      ))}
                      {NOTES.map((n, i) => (
                        <Callout key={n.k} n={n} local={locals[i]} />
                      ))}
                    </motion.div>
                    <motion.span
                      style={{ opacity: done }}
                      className="motion-only js-only text-acc-text absolute -bottom-8 left-0 font-mono text-xs"
                    >
                      ✓ Brief saved in PIVOT · every version follows it
                    </motion.span>
                  </>
                )}
              </motion.div>
            </div>
            <Tile i={0} progress={actB} className="col-span-2 md:col-span-12 lg:col-span-6">
              <p className="text-acc-text font-mono text-[11px]">Goal</p>
              <p className="mt-3 max-w-[26ch] text-[clamp(20px,2vw,30px)] leading-[1.15] font-medium tracking-[-0.02em]">
                A developer sees PIVOT design this page, then installs it.
              </p>
            </Tile>
            <Tile i={1} progress={actB} className="col-span-1 md:col-span-6 lg:col-span-3">
              <TypeSpecimen progress={actB} small />
            </Tile>
            <Tile i={2} progress={actB} className="col-span-1 md:col-span-6 lg:col-span-3">
              <p className="text-acc-text font-mono text-[11px]">Look</p>
              <div className="mt-3 flex gap-1.5">
                {["#101416", "#1f2629", "#63d0b5", "#ffffff", "#187b66"].map((c) => (
                  <span
                    key={c}
                    className="h-12 flex-1 rounded-md ring-1 ring-[color:var(--edge)]"
                    style={{ background: c }}
                  />
                ))}
              </div>
              <p className="text-ink2 mt-2 font-mono text-xs">Slate & Mint · light and dark</p>
            </Tile>
            <Tile i={3} progress={actB} className="col-span-1 md:col-span-4 lg:col-span-3">
              <p className="text-acc-text font-mono text-[11px]">References</p>
              <div className="relative mt-3 h-14">
                {PICKS.map((pk, k) => (
                  <img
                    key={pk.title}
                    src={pk.src}
                    loading="lazy"
                    decoding="async"
                    alt=""
                    className="absolute top-0 h-12 w-[4.5rem] rounded-md object-cover ring-2 ring-[color:var(--surface)]"
                    style={{ left: `${k * 18}%`, rotate: `${(k - 1.5) * 6}deg` }}
                  />
                ))}
              </div>
              <p className="text-ink2 mt-1 font-mono text-xs">4 picked of 12</p>
            </Tile>
            <Tile i={5} progress={actB} className="col-span-1 md:col-span-4 lg:col-span-3">
              <p className="text-acc-text font-mono text-[11px]">Copy</p>
              <p className="display mt-3 text-[clamp(20px,1.8vw,26px)]">It asks you back.</p>
              <p className="text-ink2 mt-1.5 text-sm">One idea per screen. Plain verbs.</p>
            </Tile>
            <Tile i={4} progress={actB} className="col-span-2 md:col-span-4 lg:col-span-6">
              <MotionCurve progress={actB} />
            </Tile>
          </div>
        </div>
      </div>
    </section>
  );
}
