// What every page shares: who is here, the list, and a copy on its way.
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { Boot, Card, ItemDetail, Me, Taken, Way } from "../shared/api";
import { api, Failed, said } from "./api";

export type Notice =
  { is: "limit"; again: number } | { is: "blocked" } | { is: "ready"; name: string; way: Way; text: string };
interface S {
  me: Me | null;
  items: Card[];
  /** Details read so far, by slug. */
  details: Record<string, ItemDetail>;
  ask: { item: Card; way: Way } | null;
  copying: string | null;
  copied: string | null;
  notice: Notice | null;
  search: boolean;
  /** Set while the owner's passkey is asked for; `done` carries on with what was pressed. */
  lock: { done: (open: boolean) => void } | null;
}

export const boot: Boot = JSON.parse(document.getElementById("boot")?.textContent ?? "null") ?? {
  me: null,
  items: [],
  previews: "",
  open: true,
};
let s: S = {
  me: boot.me,
  items: boot.items,
  details: boot.item ? { [boot.item.slug]: boot.item } : {},
  ask: null,
  copying: null,
  copied: null,
  notice: null,
  search: false,
  lock: null,
};
const listeners = new Set<() => void>();
export const get = () => s;
export const set = (p: Partial<S>) => {
  s = { ...s, ...p };
  listeners.forEach((f) => f());
};
export const useStore = () =>
  useSyncExternalStore((f) => {
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, get);

export async function refresh() {
  const [{ me }, { items }] = await Promise.all([
    api<{ me: Me | null }>("/api/me"),
    api<{ items: Card[] }>("/api/items"),
  ]);
  set({ me, items, details: {} });
}

// ---- copying --------------------------------------------------------------------------------------------------------------------

const SAID: Record<Way, [string, string]> = {
  prompt: ["Prompt copied", "Paste it in Claude Code, in your project."],
  command: ["Command copied", "Run it in a terminal. It makes a folder of its own."],
  code: ["Code copied", "Paste it in your project."],
  zip: ["Zip downloading", "Unpack it and run npm ci."],
};
let timer = 0;
function done(slug: string, way: Way) {
  set({ copied: slug });
  toast.success(SAID[way][0], { description: SAID[way][1] });
  clearTimeout(timer);
  timer = window.setTimeout(() => set({ copied: null }), 2200);
}

/** The text goes to the clipboard while it is still on its way, so the browser counts it as part of the press. */
async function toClipboard(text: Promise<string>) {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
    try {
      const blob = text.then((t) => new Blob([t], { type: "text/plain" }));
      blob.catch(() => {});
      return await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
    } catch {
      // an older browser takes no promise there; try once it has arrived
    }
  }
  await navigator.clipboard.writeText(await text);
}

export async function take(item: Pick<Card, "slug" | "name">, way: Way) {
  if (s.copying) return;
  set({ copying: item.slug });
  const got = api<Taken>("/api/copy", { body: { item: item.slug, way } });
  const written =
    way === "zip"
      ? null
      : toClipboard(got.then((t) => t.text!)).then(
          () => true,
          () => false,
        );
  try {
    const t = await got;
    if (t.counted) {
      const more = <T extends Card>(i: T): T => (i.slug === item.slug ? { ...i, copies: i.copies + 1 } : i);
      const detail = s.details[item.slug];
      set({ items: s.items.map(more), details: detail ? { ...s.details, [item.slug]: more(detail) } : s.details });
    }
    if (way === "zip") location.assign(t.url!);
    else if (!(await written)) return set({ notice: { is: "ready", name: item.name, way, text: t.text! } });
    done(item.slug, way);
  } catch (e) {
    const code = e instanceof Failed ? e.is.code : undefined;
    if (code === "signin") {
      const card = s.items.find((i) => i.slug === item.slug);
      set({ me: null, ask: card ? { item: card, way } : null });
    } else if (code === "blocked") set({ notice: { is: "blocked" } });
    else if (code === "limit") set({ notice: { is: "limit", again: (e as Failed).is.again! } });
    else toast.error("Couldn’t copy", { description: said(e) });
  } finally {
    set({ copying: null });
  }
}
/** Copies, or asks first who it is. */
export const copy = (item: Card, way: Way) => (s.me ? void take(item, way) : set({ ask: { item, way } }));

// a copy somebody asked for before signing in goes on when they come back
const KEPT = "pivot-copy";
export function signIn(provider: string, next: string, then?: { item: Card; way: Way } | null) {
  try {
    if (then) sessionStorage.setItem(KEPT, JSON.stringify({ slug: then.item.slug, way: then.way, at: Date.now() }));
    else sessionStorage.removeItem(KEPT);
  } catch {
    // without storage they press Copy again
  }
  location.assign(`/auth/${provider}?${new URLSearchParams({ next })}`);
}
export function carryOn() {
  let kept: { slug: string; way: Way; at: number } | null = null;
  try {
    kept = JSON.parse(sessionStorage.getItem(KEPT) ?? "null");
  } catch {
    // nothing kept
  }
  if (!kept || !s.me) return;
  sessionStorage.removeItem(KEPT);
  const item = s.items.find((i) => i.slug === kept.slug);
  if (item && Date.now() - kept.at < 10 * 60_000) void take(item, kept.way);
}
