import { useEffect, useState } from "react";
import { STEPS } from "./steps";

/** The step being read: the last section whose top has passed --line-at of the viewport height. */
export function useActiveStep() {
  const [active, setActive] = useState<string>("ask");
  useEffect(() => {
    let raf = 0;
    const read = () => {
      raf = 0;
      const at = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--line-at")) || 0.78;
      const y = window.innerHeight * at;
      let cur: string = "ask";
      for (const s of STEPS) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= y) cur = s.id;
      }
      const end = document.getElementById("install");
      if (end && end.getBoundingClientRect().top <= y) cur = "install";
      setActive(cur);
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
      cancelAnimationFrame(raf);
    };
  }, []);
  return active;
}
