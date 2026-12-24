import { useSyncExternalStore } from "react";
import { preferredMode, setPageMode } from "./lib/mode";
import { PICKS } from "./refs";
import type { StageApi } from "./scene/stage";

export type Look = "slate" | "edit" | "brut";

export const QUESTIONS = [
  { ask: "How should it move?", options: ["Still", "Standard", "Advanced"] },
  { ask: "How many versions?", options: ["One", "Two", "Three"] },
  { ask: "Which screen first?", options: ["Phone", "Desktop"] },
];

/** Everything the 3D parts change on this page. The stage writes it, the components read it. */
export interface PageState {
  look: Look;
  /** The line under a step that says what a press did. */
  said: { ask: string; opt: string; ref: string; brief: string; fb: string };
  /** One answer for each question, -1 while it is open. */
  answers: number[];
  /** Titles of the reference pages pulled off the rack. */
  picked: string[];
  /** The accent comes from a reference or a chip, not from PIVOT. */
  tinted: boolean;
  typeface: string;
  square: boolean;
  /** The four pictures on the finished page, by reference id. */
  tiles: string[];
  /** Notes the visitor pinned. */
  notes: { id: number; text: string }[];
  approved: boolean;
  /** What the visitor changed, for the closing line. */
  changes: string[];
}

export const INITIAL: PageState = {
  look: "slate",
  said: {
    ask: "Press the type, a colour or a picture to change this page.",
    opt: "Press an answer. This page follows it.",
    ref: "Press one: it goes onto your page and its colour becomes the accent.",
    brief: "Press the headline for another typeface, the background for other corners, or a picture to swap it.",
    fb: "Press the headline, the button, a picture or the background.",
  },
  answers: [-1, -1, -1],
  picked: [],
  tinted: false,
  typeface: "Geist",
  square: false,
  tiles: PICKS,
  notes: [],
  approved: false,
  changes: [],
};

let state = INITIAL;
const listeners = new Set<() => void>();

export const getPage = () => state;

export function setPage(patch: Partial<PageState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export const say = (key: keyof PageState["said"], text: string) => setPage({ said: { ...state.said, [key]: text } });

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const usePage = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => INITIAL,
  );

/** The running 3D stage; null while it loads, and for good without WebGL or with reduced motion. */
export const stage: { current: StageApi | null } = { current: null };

/** Puts an attribute the stylesheet reads on <html>, or takes it off. */
export function mark(name: string, value: string | null) {
  if (value === null) delete document.documentElement.dataset[name];
  else document.documentElement.dataset[name] = value;
}

/** Takes everything the visitor changed off <html>. */
export function unmark() {
  for (const k of ["type", "corner", "first", "approved"]) mark(k, null);
  for (const k of ["--accent", "--accent-light", "--headline", "--button"])
    document.documentElement.style.removeProperty(k);
}

/** Puts the page back as it came. */
export function startOver() {
  if (stage.current) return stage.current.startOver();
  unmark();
  setPage(INITIAL);
  setPageMode(preferredMode());
  scrollTo(0, 0);
}

export function approve() {
  if (state.approved) return;
  if (stage.current) stage.current.approve();
  else {
    mark("approved", "");
    setPage({ approved: true });
  }
}
