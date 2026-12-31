// The address is the page: every page has one of its own, Back and Forward work, and each entry keeps its scroll.
import { flushSync } from "react-dom";
import { useSyncExternalStore } from "react";

export type Tab = "all" | "Project" | "Component" | "Kit" | "drafts" | "withdrawn";
export type Page =
  | { page: "library"; tab: Tab }
  | { page: "item" | "draft"; id: string }
  | {
      page: "signin" | "claude" | "connect" | "account" | "numbers" | "users" | "log" | "terms" | "privacy" | "missing";
    };

const TABS: Record<string, Tab> = {
  projects: "Project",
  components: "Component",
  kits: "Kit",
  drafts: "drafts",
  withdrawn: "withdrawn",
};
export const tabHref = (t: Tab) => {
  const word = Object.entries(TABS).find(([, v]) => v === t)?.[0];
  return word ? `/?show=${word}` : "/";
};
const PLAIN = ["signin", "claude", "connect", "account", "numbers", "users", "log", "terms", "privacy"] as const;

export function read(url: string): Page {
  const { pathname, searchParams } = new URL(url, location.origin);
  if (pathname === "/") return { page: "library", tab: TABS[searchParams.get("show") ?? ""] ?? "all" };
  const [, first, id, more] = pathname.split("/");
  if (first === "d" && id && !more) return { page: "item", id: decodeURIComponent(id) };
  if (first === "drafts" && id && !more) return { page: "draft", id };
  const plain = PLAIN.find((p) => p === first);
  return plain && !id ? { page: plain } : { page: "missing" };
}

let href = location.pathname + location.search;
/** Pages opened since this one was loaded: Back stays here while it is above zero. */
let depth = 0;
const listeners = new Set<() => void>();
const tell = () => flushSync(() => listeners.forEach((f) => f()));

if (typeof history !== "undefined") history.scrollRestoration = "manual";

export function go(to: string, { replace = false, keepScroll = false } = {}) {
  if (to === href) return;
  const swap = () => {
    if (replace) history.replaceState(history.state, "", to);
    else {
      history.replaceState({ ...history.state, y: scrollY }, "");
      history.pushState({ depth: ++depth }, "", to);
    }
    href = to;
    tell();
  };
  swap();
  if (keepScroll) return;
  scrollTo(0, 0);
  // the next Tab starts from the page's top, and a screen reader hears that the page changed
  document.getElementById("main")?.focus({ preventScroll: true });
}

/** Back to where the person came from here, or to `otherwise` when this page was opened by its own address. */
export function back(otherwise: string) {
  if (depth > 0) history.back();
  else go(otherwise);
}

addEventListener("popstate", (e) => {
  const state = e.state as { y?: number; depth?: number } | null;
  depth = state?.depth ?? 0;
  href = location.pathname + location.search;
  tell();
  scrollTo(0, state?.y ?? 0);
});

export const useHref = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => {
        listeners.delete(f);
      };
    },
    () => href,
  );
