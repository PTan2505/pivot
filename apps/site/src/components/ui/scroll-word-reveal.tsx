"use client";

import { motion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { Fragment, useRef } from "react";
import { cn } from "@/lib/utils";
import { useMap } from "@/lib/motion";

/** Scroll word reveal (21st, motion.dev): each word lights up as the paragraph scrolls past. */
export function ScrollWordReveal({
  text,
  className,
  progress,
}: {
  text: string;
  className?: string;
  /** Drive it from a pinned section's progress instead of the paragraph's own position. */
  progress?: MotionValue<number>;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  const own = useScroll({ target: ref, offset: ["start 0.85", "end 0.5"] }).scrollYProgress;
  const scrollYProgress = progress ?? own;
  const words = text.split(" ");
  return (
    <p ref={ref} className={cn("flex flex-wrap", className)}>
      {words.map((w, i) => (
        <Fragment key={i}>
          <Word progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]}>
            {w}
          </Word>{" "}
        </Fragment>
      ))}
    </p>
  );
}

function Word({
  children,
  progress,
  range,
}: {
  children: string;
  progress: MotionValue<number>;
  range: [number, number];
}) {
  const opacity = useMap(progress, range, [0.16, 1]);
  return (
    <motion.span data-rest style={{ opacity }} className="mr-[0.26em]">
      {children}
    </motion.span>
  );
}
