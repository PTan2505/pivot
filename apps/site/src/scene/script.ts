import { fit, type Key, type Shot, shot } from "./camera";
import { isPortrait, lerp, rad } from "./math";
import type { PageMeasures } from "./page-model";

/** The scroll story, in order. Each has a section with data-scene. */
export const STEPS = ["ask", "opt", "ref", "brief", "ver", "fb", "app", "build"] as const;
export type Step = (typeof STEPS)[number];
/** Where each step's pinned stretch starts and ends, in scroll px. */
export type Marks = Record<Step, [start: number, end: number]>;

/**
 * `w` is the world width that fills the frame, `h` a height that must fit too. Landscape widths are set for 16:10;
 * on a wider window the same height still fits, so an object keeps clear of the words and the top bar.
 */
type Frame = Omit<Partial<Shot>, "d"> & { w: number; h?: number };

/** The camera's keys: two per step, a portrait set and a landscape set. The last ones look straight at the page. */
export function cameraKeys(marks: Marks, page: PageMeasures): Key[] {
  // the finished page as a phone page on a wide screen: come closer
  const zoom = !isPortrait() && page.w < 8 ? 0.82 : 1;
  const low = Math.max(1, 780 / innerHeight); // the words above the three models take a fixed height
  const keys: Key[] = [];
  const add = (step: Step, t: number, { w, h = isPortrait() ? undefined : w / 1.6, ...o }: Frame, near = 1) =>
    keys.push([lerp(...marks[step], t), shot({ ...o, d: fit(o.fov ?? 27, w * near, h && h * near) })]);

  if (isPortrait()) {
    add("ask", 0, { z: 0.6, az: -24, el: 8, w: 7.4, h: 18.6, fov: 24, sx: 0.02, sy: 0.24 });
    add("ask", 1, { z: 0.6, az: -8, el: 6, w: 7.4, h: 18.6, fov: 24, sy: 0.24 });
    add("opt", 0, { az: -20, el: 12, w: 10.4, sy: 0.15 });
    add("opt", 1, { az: -10, el: 10, w: 10, sy: 0.15 });
    add("ref", 0, { az: -8, el: -16, w: 9.4, sy: 0.17 });
    add("ref", 1, { az: 6, el: -21, w: 9.4, sy: 0.17 });
    add("brief", 0, { z: 2.2, az: -38, el: 10, w: 8.6, h: 17.5, fov: 20, sy: 0.13 });
    add("brief", 1, { z: 2.2, az: -30, el: 9, w: 8.6, h: 17.2, fov: 20, sy: 0.13 });
    add("ver", 0, { az: -20, el: 8, w: 6, h: 17, fov: 20, sy: 0.205 });
    add("ver", 1, { az: 12, el: 7, w: 6, h: 17, fov: 20, sy: 0.205 });
    add("fb", 0, { y: 1.2, az: 16, el: 10, w: 5, h: 13, fov: 24, sy: 0.21 });
    add("fb", 1, { y: 1.2, az: 8, el: 9, w: 5, h: 13, fov: 24, sy: 0.21 });
    add("app", 0, { y: -1, el: 12, w: 7, h: 18.5, fov: 24, sy: 0.16 });
    add("app", 1, { y: -1, el: 10, w: 7, h: 18.5, fov: 24, sy: 0.16 });
    add("build", 0, { az: -16, el: 10, w: 6, h: 17, fov: 24, sy: 0.23 });
    add("build", 0.32, { az: -10, el: 8, w: 6, h: 16.6, fov: 24, sy: 0.23 });
  } else {
    add("ask", 0, { x: 0.4, y: -0.1, z: 1, az: -31, el: 9, w: 24.6, fov: 24, sx: 0.27, sy: 0.03 });
    add("ask", 1, { x: 0.4, y: -0.1, z: 1, az: -14, el: 6, w: 24.2, fov: 24, sx: 0.27, sy: 0.03 });
    add("opt", 0, { az: -32, el: 14, w: 18.4, fov: 20, sx: 0.21, sy: 0.03 });
    add("opt", 1, { az: -20, el: 11, w: 17.8, fov: 20, sx: 0.21, sy: 0.03 });
    add("ref", 0, { y: -0.2, az: -10, el: -16, w: 18.6, fov: 20, sx: 0.21, sy: 0.03 });
    add("ref", 1, { y: -0.2, az: 6, el: -21, w: 18, fov: 20, sx: 0.21, sy: 0.03 });
    add("brief", 0, { z: 2.4, az: -47, el: 11, w: 27.5, fov: 18, sx: 0.215, sy: 0.02 }, zoom);
    add("brief", 1, { z: 2.4, az: -39, el: 9, w: 26.8, fov: 18, sx: 0.215, sy: 0.02 }, zoom);
    add("ver", 0, { az: -27, el: 9, w: 25.4, fov: 18, sx: 0.215, sy: 0.02 }, zoom);
    add("ver", 1, { az: -14, el: 7, w: 24.6, fov: 18, sx: 0.215, sy: 0.02 }, zoom);
    add("fb", 0, { x: -1, y: 0.2, az: -22, el: 12, w: 23, fov: 20, sx: 0.21, sy: 0.02 }, zoom);
    add("fb", 1, { x: -1, y: 0.2, az: -14, el: 10, w: 22.4, fov: 20, sx: 0.21, sy: 0.02 }, zoom);
    add("app", 0, { y: -1.3, az: -5, el: 12, w: 28, fov: 22, sy: 0.1 }, low);
    add("app", 1, { y: -1.3, az: 5, el: 9, w: 27.4, fov: 22, sy: 0.1 }, low);
    add("build", 0, { az: -26, el: 11, w: 24.4, fov: 20, sx: 0.215, sy: 0.02 }, zoom);
    add("build", 0.32, { az: -18, el: 9, w: 24, fov: 20, sx: 0.215, sy: 0.02 }, zoom);
  }
  // straight on, at the distance where 9 world units fill the viewport: the model covers the page exactly
  const square = shot({ d: 4.5 / Math.tan(rad(13.5)) });
  keys.push([lerp(...marks.build, 0.78), square], [lerp(...marks.build, 1), square]);
  return keys;
}
