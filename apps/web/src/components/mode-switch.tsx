"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

/**
 * Light or dark Slate & Mint (design session 27894521). PIVOT follows the system setting until the owner picks a
 * mode here; next-themes remembers the pick. Both icons are rendered and CSS shows the one for the mode it switches
 * to (a sun in dark mode, a moon in light mode), so the server HTML matches whatever mode the page opens in.
 */
const noop = () => () => {};

export function ModeSwitch({ className, ...rest }: { className?: string; "data-nb"?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  // false on the server and during hydration, true after: the theme is only known in the browser
  const mounted = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  const light = mounted && resolvedTheme === "light";
  return (
    <button
      {...rest}
      type="button"
      aria-label="Light mode"
      aria-pressed={light}
      onClick={() => setTheme(resolvedTheme === "light" ? "dark" : "light")}
      className={cn(
        "grid shrink-0 place-items-center rounded-full text-ink-secondary transition-colors duration-150 hover:bg-surface hover:text-ink focus-visible:outline-2 [&_svg]:size-[18px]",
        className,
      )}
    >
      <Sun aria-hidden className="in-[.light]:hidden" />
      <Moon aria-hidden className="hidden in-[.light]:block" />
    </button>
  );
}
