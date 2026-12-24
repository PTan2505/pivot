import { lerp, rad, smooth } from "./math";

/**
 * One camera position, orbiting a point. World: x right, y up the page, z towards the viewer; the
 * viewport is 9 units high for the page model. Angles are in degrees.
 */
export interface Shot {
  x: number;
  y: number;
  z: number;
  /** Walks round the object's upright axis, so type keeps its proportions. */
  az: number;
  /** Degrees off looking straight at the page. */
  el: number;
  /** Distance. */
  d: number;
  fov: number;
  /** Shifts the frame, as a share of the viewport. */
  sx: number;
  sy: number;
}

export type Key = [scrollY: number, shot: Shot];

export const shot = (o: Partial<Shot>): Shot => ({
  x: 0,
  y: 0,
  z: 0,
  az: 0,
  el: 0,
  d: 20,
  fov: 27,
  sx: 0,
  sy: 0,
  ...o,
});

/** The distance at which a world width (and height) fills the viewport. */
export const fit = (fov: number, w: number, h = 0) =>
  Math.max(w / (innerWidth / innerHeight), h) / (2 * Math.tan(rad(fov / 2)));

/** The shot at a scroll position: eased between neighbours, still where two neighbours match. */
export function shotAt(keys: Key[], y: number): Shot {
  let i = 0;
  while (i < keys.length - 2 && y > keys[i + 1][0]) i++;
  const [ya, a] = keys[i];
  const [yb, b] = keys[i + 1];
  const t = smooth((y - ya) / Math.max(1, yb - ya));
  const out = { ...a };
  for (const k of Object.keys(out) as (keyof Shot)[]) out[k] = lerp(a[k], b[k], t);
  return out;
}
