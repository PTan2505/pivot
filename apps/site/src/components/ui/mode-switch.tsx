"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

type Mode = "light" | "dark";
const KEY = "pivot-mode";

function systemMode(): Mode {
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function stored(): Mode | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

function apply(mode: Mode) {
  document.documentElement.dataset.mode = mode;
  // the browser chrome takes the page's mode, not the system's
  for (const m of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'))
    m.content = mode === "light" ? "#ffffff" : "#101416";
}

/**
 * Light or dark Slate & Mint. The page follows the system setting (index.html sets data-mode before the
 * first paint) until the visitor picks one here; the pick is remembered in localStorage.
 * Both icons are rendered and CSS shows the right one, so the prerendered HTML matches any mode.
 */
export function ModeSwitch() {
  const [light, setLight] = useState(false);

  useEffect(() => {
    setLight(document.documentElement.dataset.mode === "light");
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onSystem = () => {
      if (stored()) return;
      const m = systemMode();
      apply(m);
      setLight(m === "light");
    };
    mq.addEventListener("change", onSystem);
    return () => mq.removeEventListener("change", onSystem);
  }, []);

  const toggle = () => {
    const next: Mode = document.documentElement.dataset.mode === "light" ? "dark" : "light";
    apply(next);
    setLight(next === "light");
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* private mode: the pick lasts for this visit */
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={light}
      aria-label="Light mode"
      className="text-ink2 hover:text-ink grid size-11 place-items-center rounded-full transition-colors sm:size-9"
    >
      <Sun aria-hidden className="mode-sun size-[18px]" />
      <Moon aria-hidden className="mode-moon size-[18px]" />
    </button>
  );
}
