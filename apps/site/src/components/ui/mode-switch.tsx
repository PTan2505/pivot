import { Moon, Sun } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { followSystemMode, onModeChange, pageMode, setPageMode } from "@/lib/mode";

/**
 * Light or dark Slate & Mint. The page follows the system setting until the visitor picks one here; the pick
 * is remembered. Both icons are rendered and CSS shows the right one, so the prerendered HTML matches any mode.
 */
export function ModeSwitch() {
  const mode = useSyncExternalStore(onModeChange, pageMode, () => "dark" as const);
  useEffect(followSystemMode, []);
  return (
    <button
      type="button"
      onClick={() => setPageMode(mode === "light" ? "dark" : "light", { remember: true })}
      aria-pressed={mode === "light"}
      aria-label="Light mode"
      className="text-ink2 hover:text-ink grid size-11 place-items-center rounded-full transition-colors md:size-9"
    >
      <Sun aria-hidden className="mode-sun size-[18px]" />
      <Moon aria-hidden className="mode-moon size-[18px]" />
    </button>
  );
}
