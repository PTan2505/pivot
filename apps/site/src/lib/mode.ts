export type Mode = "light" | "dark";

const KEY = "pivot-mode";
const CHANGED = "pivot:mode";

/** The page's mode: index.html sets it before the first paint, from the visitor's pick or the system. */
export const pageMode = (): Mode => (document.documentElement.dataset.mode === "light" ? "light" : "dark");

function storedMode(): Mode | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

/** Puts a mode on the page. Only the top bar's switch remembers it; the 3D parts change this visit only. */
export function setPageMode(mode: Mode, { remember = false } = {}) {
  document.documentElement.dataset.mode = mode;
  // the browser chrome takes the page's mode, not the system's
  for (const m of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'))
    m.content = mode === "light" ? "#ffffff" : "#101416";
  if (remember)
    try {
      localStorage.setItem(KEY, mode);
    } catch {
      /* private mode: the pick lasts for this visit */
    }
  window.dispatchEvent(new Event(CHANGED));
}

/** The visitor's pick, else the system setting. */
export const preferredMode = (): Mode =>
  storedMode() ?? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");

export function onModeChange(listener: () => void, signal?: AbortSignal) {
  window.addEventListener(CHANGED, listener, { signal });
  return () => window.removeEventListener(CHANGED, listener);
}

/** Follows the system setting while the visitor hasn't picked a mode. */
export function followSystemMode() {
  const mq = matchMedia("(prefers-color-scheme: light)");
  const onSystem = () => {
    if (!storedMode()) setPageMode(preferredMode());
  };
  mq.addEventListener("change", onSystem);
  return () => mq.removeEventListener("change", onSystem);
}
