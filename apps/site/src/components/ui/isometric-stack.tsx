"use client";

import { motion } from "framer-motion";
import { LOOKS } from "@/steps";
import { MiniPage } from "./mini-page";
import { cn } from "@/lib/utils";
import { useIsLg } from "@/lib/use-is-lg";

/** Isometric Card Stack (21st, wrapcoders): three looks as panes in depth; the active one lifts forward.
 *  Decorative (the look buttons name the versions), so hidden from screen readers; the panes behind are dimmed. */
export function IsometricStack({ active }: { active: number }) {
  // In one column the stack sits under the copy: a shorter lift keeps the active pane off the text.
  const lift = useIsLg() ? { on: 150, step: 70 } : { on: 60, step: 30 };
  return (
    <div
      aria-hidden
      className="relative mx-auto mt-10 aspect-[16/12] w-full max-w-[720px] lg:mt-0"
      style={{ perspective: "1800px" }}
    >
      <div
        className="absolute inset-0"
        style={{ transformStyle: "preserve-3d", transform: "rotateX(52deg) rotateZ(-38deg)" }}
      >
        {LOOKS.map((l, i) => {
          const on = i === active;
          const off = i - 1;
          return (
            <motion.div
              key={l.id}
              className="absolute top-[18%] left-[14%] w-[72%]"
              initial={false}
              animate={{
                x: off * 34,
                y: off * -34,
                z: on ? lift.on + i * lift.step : i * lift.step,
                opacity: on ? 1 : 0.62,
              }}
              transition={{ type: "spring", stiffness: 170, damping: 24 }}
              style={{ transformStyle: "preserve-3d" }}
            >
              <MiniPage
                look={l.id}
                className={cn(
                  "aspect-[16/10] rounded-[10px] shadow-[0_40px_70px_-30px_rgb(0_0_0/0.9)]",
                  on ? "ring-acc ring-2" : "ring-1 ring-black/20",
                )}
              />
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
