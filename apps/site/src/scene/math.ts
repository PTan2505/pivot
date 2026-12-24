export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  t = clamp(t);
  return t * t * (3 - 2 * t);
};
/** How far t is from a to b, 0–1. */
export const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const rad = (deg: number) => (deg * Math.PI) / 180;

/** Phones and portrait tablets share the portrait composition (the `tall` variant in index.css). */
export const isPortrait = () => innerWidth < 768 || innerWidth / innerHeight < 0.9;

export const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
