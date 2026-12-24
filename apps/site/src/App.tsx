import { MotionConfig, motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ApprovalCard } from "@/components/ui/approval-card";
import { CommandLine } from "@/components/ui/command-line";
import { FeedbackCanvas } from "@/components/ui/feedback-canvas";
import { ImageComparison } from "@/components/ui/image-comparison";
import { IsometricStack } from "@/components/ui/isometric-stack";
import { PerspectiveTunnel, RefGrid } from "@/components/ui/perspective-tunnel";
import { PromptBox } from "@/components/ui/prompt-box";
import { QuestionCard } from "@/components/ui/question-card";
import { ScriptCopyButton } from "@/components/ui/script-copy-button";
import { ScrollWordReveal } from "@/components/ui/scroll-word-reveal";
import { StepRail } from "@/components/ui/step-rail";
import { TaskSteps } from "@/components/ui/task-steps";
import { cn } from "@/lib/utils";
import { PICKS } from "@/refs";
import { LOOKS, STEPS, wearLook } from "@/steps";
import { useActiveStep } from "@/use-active-step";
import { ModeSwitch } from "@/components/ui/mode-switch";

import { HeroWall, wrap } from "@/sections/hero";
import { BriefCombined } from "@/sections/brief";
import { useMap, usePlayOnReach } from "@/lib/motion";

// Approved: round 16 version 2 (Reference wall hero), with the Brief's two motions combined.
const Hero = HeroWall;
const Brief = BriefCombined;

function Header() {
  return (
    <header className="fixed inset-x-0 top-0 z-50">
      <div className={cn(wrap, "pt-3")}>
        <div className="glass flex h-12 items-center gap-2 rounded-full pr-1.5 pl-5">
          <a href="#ask" className="text-ink font-mono text-sm font-semibold tracking-wide">
            PIVOT
          </a>
          <nav className="ml-auto flex items-center gap-1" aria-label="Main">
            <a href="#options" className="text-ink2 hover:text-ink hidden rounded-full px-3 py-1.5 text-sm sm:block">
              How it works
            </a>
            <a
              href="https://github.com/PTan2505/pivot"
              className="text-ink2 hover:text-ink rounded-full px-3 py-1.5 text-sm"
            >
              GitHub
            </a>
            <ModeSwitch />
            <a href="#install" className="bg-btn text-on-btn rounded-full px-4 py-1.5 text-sm font-medium">
              Install
            </a>
          </nav>
        </div>
      </div>
    </header>
  );
}

function StepHead({
  title,
  children,
  className,
}: {
  step: string;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <h2 className="display h2 max-w-[14ch]">{title}</h2>
      <p className="text-ink2 mt-5 max-w-[46ch] text-lg leading-relaxed">{children}</p>
    </div>
  );
}

function Options() {
  const ref = useRef<HTMLElement>(null);
  const play = usePlayOnReach(ref, { pinned: true });
  return (
    <section id="options" ref={ref} className="track relative h-[150vh]">
      <div className="stick sticky top-0 flex h-svh items-center py-24">
        <div className={cn(wrap, "grid items-center gap-12 lg:grid-cols-2")}>
          <StepHead step="options" title="It asks you back.">
            How it should move, how many versions, desktop or phone first. You pick each answer from a short list.
          </StepHead>
          <div className="flex lg:justify-end">
            <QuestionCard play={play} />
          </div>
        </div>
      </div>
    </section>
  );
}

function References() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const scale = useMap(scrollYProgress, [0, 0.5, 1], [0.86, 1, 1.12]);
  const opacity = useMap(scrollYProgress, [0, 0.08, 0.86, 1], [0.7, 1, 1, 0]);
  const pickedOpacity = useMap(scrollYProgress, [0.55, 0.7], [0, 1]);
  return (
    <section id="references" ref={ref} className="track relative h-[420vh]">
      <div className="stick sticky top-0 flex h-svh flex-col items-center justify-center overflow-hidden py-24">
        <div className="motion-only js-only absolute inset-0">
          <PerspectiveTunnel progress={scrollYProgress} />
        </div>
        <motion.div data-rest style={{ scale, opacity }} className="relative z-[200] px-6 text-center">
          <div
            aria-hidden
            className="absolute -inset-x-40 -inset-y-32 -z-10"
            style={{
              background:
                "radial-gradient(closest-side, var(--bg) 55%, color-mix(in oklab, var(--bg) 70%, transparent) 75%, transparent)",
            }}
          />
          <h2 className="display h2 mx-auto max-w-[13ch]">It works from real pages.</h2>
          <p className="text-ink2 mx-auto mt-5 max-w-[44ch] text-lg leading-relaxed">
            Your saved pages come first. When they fall short, it searches free component catalogs. You pick the ones it
            works from.
          </p>
          <p className="sr-only">Twelve sample pages fly past; four are picked: Halden, Orbit, Kōen and Fern.</p>
        </motion.div>
        <motion.p
          data-rest
          style={{ opacity: pickedOpacity }}
          className="motion-only js-only bg-surface text-ink2 absolute bottom-24 z-20 rounded-full px-4 py-2 font-mono text-xs"
        >
          4 of 12 picked · {PICKS.map((p) => p.title).join(", ")}
        </motion.p>
        <div className={cn(wrap, "relative z-10 mt-12")}>
          <RefGrid />
        </div>
      </div>
    </section>
  );
}

function Versions() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const [active, setActive] = useState(0);
  const reduce = useReducedMotion();
  useMotionValueEvent(scrollYProgress, "change", (p) => {
    // With reduced motion the step isn't pinned, so the scroll can't choose the look: the buttons do.
    if (reduce) return;
    const i = Math.min(2, Math.floor(p * 3));
    setActive(i);
    wearLook(p <= 0.001 ? "slate" : LOOKS[i].id);
  });
  const go = (i: number) => {
    if (reduce) {
      setActive(i);
      wearLook(LOOKS[i].id);
      return;
    }
    const el = ref.current!;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const run = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + run * ((i + 0.5) / 3), behavior: "smooth" });
  };
  return (
    <section id="versions" ref={ref} className="track relative h-[360vh]">
      <div className="stick sticky top-0 flex h-svh items-center py-24">
        <div className={cn(wrap, "grid items-center gap-8 lg:grid-cols-12")}>
          <div className="lg:col-span-5">
            <StepHead step="versions" title="Then three versions.">
              One brief, three versions side by side in PIVOT. Keep scrolling: this page wears each one.
            </StepHead>
            <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Versions">
              {LOOKS.map((l, i) => (
                <button
                  key={l.id}
                  type="button"
                  aria-pressed={i === active}
                  onClick={() => go(i)}
                  className={cn(
                    "rounded-pill px-4 py-2 text-sm transition-colors",
                    i === active ? "bg-ink text-bg" : "bg-surface text-ink2 hover:text-ink",
                  )}
                >
                  {i + 1} · {l.name}
                </button>
              ))}
            </div>
          </div>
          <div className="lg:col-span-7">
            <IsometricStack active={active} />
          </div>
        </div>
      </div>
    </section>
  );
}

/** Steps 6–8 follow steps 2–5: pinned on desktop, heading and lead on the left, the demonstration on the right,
 *  played by the scroll and still usable by hand. */
function PinnedStep({
  id,
  height,
  children,
}: {
  id: string;
  height: string;
  children: (play: number) => React.ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const play = usePlayOnReach(ref);
  return (
    <section id={id} ref={ref} className={cn("track relative", height)}>
      <div className="stick top-0 flex items-center py-[14svh] lg:sticky lg:h-svh lg:py-24">
        <div className={cn(wrap, "grid items-center gap-10 lg:grid-cols-12 lg:gap-12")}>{children(play)}</div>
      </div>
    </section>
  );
}

function Feedback() {
  return (
    <PinnedStep id="feedback" height="lg:h-[160vh]">
      {(p) => (
        <>
          <StepHead step="feedback" title="Then you point at what to change." className="lg:col-span-4">
            In PIVOT you leave notes on the version itself, on a part or pinned anywhere. Claude Code reads each one and
            draws the next round. Try it here.
          </StepHead>
          <div className="lg:col-span-8">
            <FeedbackCanvas play={p} />
          </div>
        </>
      )}
    </PinnedStep>
  );
}

function Approve() {
  return (
    <PinnedStep id="approve" height="lg:h-[160vh]">
      {(p) => (
        <>
          <div className="lg:col-span-5">
            <StepHead step="approve" title="You approve one.">
              In PIVOT, with a passphrase only you know, or in the chat. Nothing is built before that. Drag to compare.
            </StepHead>
            <ApprovalCard play={p} className="mt-8" />
          </div>
          <div className="lg:col-span-7">
            <ImageComparison play={p} />
          </div>
        </>
      )}
    </PinnedStep>
  );
}

function Build() {
  return (
    <PinnedStep id="build" height="lg:h-[150vh]">
      {(p) => (
        <>
          <StepHead step="build" title="Claude Code builds it, then checks it." className="lg:col-span-5">
            With your project&rsquo;s own components. These checks run on this page, in your browser, as you read.
          </StepHead>
          <div className="lg:col-span-7">
            <TaskSteps play={p} />
          </div>
        </>
      )}
    </PinnedStep>
  );
}

function Install() {
  return (
    <section id="install" className="relative flex min-h-svh flex-col justify-center overflow-hidden py-24">
      <div
        aria-hidden
        className="absolute bottom-[-30%] left-1/2 size-[80vmax] -translate-x-1/2 rounded-full opacity-50 blur-3xl"
        style={{
          background: "radial-gradient(circle, color-mix(in oklab, var(--acc) 22%, transparent), transparent 60%)",
        }}
      />
      <div className={cn(wrap, "relative")}>
        <h2 className="display h1 max-w-[12ch]">Set up in three commands.</h2>
        <p className="text-ink2 mt-6 max-w-[44ch] text-lg leading-relaxed sm:text-xl">
          PIVOT runs on your machine, next to Claude Code. You need Node.js 22 or newer.
        </p>
        <ScriptCopyButton className="mt-10" />
        <p className="text-ink2 mt-8 text-[15px]">Set the passphrase that approves designs, in your own terminal:</p>
        <CommandLine command="npx pivot-studio passphrase" className="sm:max-w-[560px]" />
        <p className="text-ink2 mt-6 text-[15px]">
          Then add the Claude Code plugin and start a new Claude Code session:
        </p>
        <CommandLine command="claude plugin install pivot --marketplace PTan2505/pivot" className="sm:max-w-[560px]" />
      </div>
      <footer className={cn(wrap, "text-muted relative mt-24 flex flex-wrap gap-x-6 gap-y-2 font-mono text-xs")}>
        <span>MIT licence</span>
        <a href="https://github.com/PTan2505/pivot" className="hover:text-ink">
          GitHub
        </a>
        <span>Designed with PIVOT</span>
      </footer>
    </section>
  );
}

export default function App() {
  const active = useActiveStep();
  // Hydrated: the CSS failsafe that shows every step's end state stands down (index.css).
  useEffect(() => document.documentElement.classList.add("hydrated"), []);
  return (
    <MotionConfig reducedMotion="user">
      <a
        href="#install"
        className="focus:bg-btn focus:text-on-btn sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:px-4 focus:py-2"
      >
        Skip to install
      </a>
      <Header />
      <StepRail active={active} />
      <main>
        <Hero />
        <Options />
        <References />
        <Brief />
        <Versions />
        <Feedback />
        <Approve />
        <Build />
        <Install />
      </main>
    </MotionConfig>
  );
}
