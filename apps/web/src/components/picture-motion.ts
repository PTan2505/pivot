"use client";

import { gsap } from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { useLayoutEffect, useRef, type RefObject } from "react";

gsap.registerPlugin(CustomEase);

let eased = false;
/** The house eases for GSAP: the same curves as `--ease-arrive` and `--ease-move` in globals.css. */
export function eases() {
  if (eased) return;
  CustomEase.create("pivot-arrive", "0.22,1,0.36,1");
  CustomEase.create("pivot-move", "0.65,0,0.35,1");
  eased = true;
}

export const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** --t-travel, in seconds: a picture or the wall moving. */
export const TRAVEL = 0.34;

export type Box = { left: number; top: number; width: number; height: number };
export const boxOf = (r: DOMRect): Box => ({ left: r.left, top: r.top, width: r.width, height: r.height });

/** Puts `el` where `from` was, then lets it travel to its own place. Transform only, so nothing around it reflows. */
export function travelFrom(el: HTMLElement, from: Box, opts: { uniform?: boolean } = {}) {
  const to = el.getBoundingClientRect();
  if (!to.width || !to.height) return null;
  eases();
  const sx = from.width / to.width;
  const sy = opts.uniform ? sx : from.height / to.height;
  return gsap.fromTo(
    el,
    { x: from.left - to.left, y: from.top - to.top, scaleX: sx, scaleY: sy, transformOrigin: "0 0", zIndex: 5 },
    {
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      duration: TRAVEL,
      ease: "pivot-arrive",
      force3D: false,
      clearProps: "transform,transformOrigin,zIndex",
    },
  );
}

/** The picture just pressed, for the page it opens to grow out of. */
let pressed: { id: string; at: number; box: Box } | null = null;

export function rememberPicture(id: string, frame: Element | null) {
  pressed = frame ? { id, at: performance.now(), box: boxOf(frame.getBoundingClientRect()) } : null;
}

/**
 * M2: the item's page opens out of the card that was pressed: its picture travels from the card to the stage while the
 * words fade in. Skipped when the page took too long to arrive, and with reduced motion.
 */
export function usePictureArrival(id: string, stage: RefObject<HTMLElement | null>, ready: boolean) {
  useLayoutEffect(() => {
    if (!ready) return;
    const p = pressed;
    pressed = null;
    const el = stage.current;
    if (!p || p.id !== id || !el || reduced() || performance.now() - p.at > 900) return;
    const to = el.getBoundingClientRect();
    // both show the top of the page, so the card's crop is matched by the stage's width; the rest is uncovered
    const scale = p.box.width / to.width;
    travelFrom(el, p.box, { uniform: true });
    const hidden = Math.max(0, to.height - p.box.height / scale);
    const round = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 16;
    gsap.fromTo(
      el,
      { clipPath: `inset(0px 0px ${hidden}px 0px round ${round / scale}px)` },
      {
        clipPath: `inset(0px 0px 0px 0px round ${round}px)`,
        duration: TRAVEL,
        ease: "pivot-arrive",
        clearProps: "clipPath",
      },
    );
  }, [id, stage, ready]);
}

/**
 * M5 on an item's page: from one captured width to the next the picture narrows or widens and the stage closes up around
 * it. Call the returned function right before the change; `width` says which one shows.
 */
export function useWidthTravel(stage: RefObject<HTMLElement | null>, width: string) {
  const before = useRef<{ stage: number; picture: number } | null>(null);
  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    const el = stage.current;
    const picture = el?.querySelector<HTMLElement>("[data-picture]");
    if (!was || !el || !picture || reduced()) return;
    const timing = { duration: TRAVEL * 1000, easing: "cubic-bezier(0.65, 0, 0.35, 1)" };
    const now = { stage: el.offsetHeight, picture: picture.offsetWidth };
    el.animate(
      [
        { height: `${was.stage}px`, overflow: "clip" },
        { height: `${now.stage}px`, overflow: "clip" },
      ],
      timing,
    );
    picture.animate([{ maxWidth: `${was.picture}px` }, { maxWidth: `${now.picture}px` }], timing);
  }, [stage, width]);
  return () => {
    const el = stage.current;
    const picture = el?.querySelector<HTMLElement>("[data-picture]");
    before.current = el && picture ? { stage: el.offsetHeight, picture: picture.offsetWidth } : null;
  };
}
