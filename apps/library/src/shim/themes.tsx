// Stands in for next-themes: the mode on <html> is the state, public/theme.js sets the first one.
import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const mode = () => (document.documentElement.classList.contains("light") ? "light" : "dark");

function put(next: string, remember: boolean) {
  const c = document.documentElement.classList;
  c.remove("light", "dark");
  c.add(next);
  if (remember)
    try {
      localStorage.setItem("pivot-mode", next);
    } catch {
      // private windows may refuse; the mode still holds until the page is closed
    }
  listeners.forEach((f) => f());
}

matchMedia("(prefers-color-scheme: light)").addEventListener("change", (e) => {
  let picked: string | null = null;
  try {
    picked = localStorage.getItem("pivot-mode");
  } catch {
    // as above
  }
  if (!picked) put(e.matches ? "light" : "dark", false);
});

export function useTheme() {
  const theme = useSyncExternalStore((f) => {
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, mode);
  return { theme, resolvedTheme: theme, setTheme: (next: string) => put(next, true) };
}
