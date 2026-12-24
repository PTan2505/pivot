import { clamp, isPortrait } from "./math";

/** A damped spring: `to` is its target, `v` its velocity (set it to give a push). */
export class Spring {
  x: number;
  to: number;
  v = 0;
  private k: number;
  private c: number;

  constructor(x = 0, seconds = 0.5, bounce = 0) {
    this.x = this.to = x;
    this.k = ((2 * Math.PI) / seconds) ** 2;
    this.c = (4 * Math.PI * (1 - bounce)) / seconds;
  }

  reset(x = 0) {
    this.x = this.to = x;
    this.v = 0;
  }

  /** Advances by dt seconds; true while it still moves. */
  step(dt: number) {
    const h = dt / 4;
    for (let i = 0; i < 4; i++) {
      this.v += (-this.k * (this.x - this.to) - this.c * this.v) * h;
      this.x += this.v * h;
    }
    const moving = Math.abs(this.x - this.to) > 5e-4 || Math.abs(this.v) > 5e-3;
    if (!moving) this.reset(this.to);
    return moving;
  }
}

export interface Loop {
  /** Keeps drawing for at least this many ms. */
  kick(ms?: number): void;
  /** Snaps the damped scroll to the real one. */
  jump(): void;
  readonly y: number;
  /** The pointer from -1 to 1, damped, and still while the page scrolls. */
  readonly lean: { x: number; y: number };
}

/** Damped scroll and a loop that draws only while something moves: draw returns true to keep going. */
export function startLoop(draw: (y: number, dt: number, now: number) => boolean, signal: AbortSignal): Loop {
  let y = scrollY;
  let last = performance.now();
  let until = last + 3000;
  const lean = { x: 0, y: 0 };
  const aim = { x: 0, y: 0 };
  const loop: Loop = {
    kick(ms = 400) {
      until = Math.max(until, performance.now() + ms);
    },
    jump() {
      y = scrollY;
      loop.kick();
    },
    get y() {
      return y;
    },
    lean,
  };
  if (matchMedia("(hover: hover) and (pointer: fine)").matches)
    addEventListener(
      "pointermove",
      (e) => {
        aim.x = (e.clientX / innerWidth) * 2 - 1;
        aim.y = (e.clientY / innerHeight) * 2 - 1;
        loop.kick(500);
      },
      { passive: true, signal },
    );
  addEventListener("scroll", () => loop.kick(500), { passive: true, signal });

  const tick = (now: number) => {
    if (signal.aborted) return;
    requestAnimationFrame(tick);
    const dt = Math.min(1 / 30, (now - last) / 1000);
    last = now;
    if (document.hidden) return;
    const gap = scrollY - y;
    if (Math.abs(gap) > innerHeight * 1.5) y = scrollY;
    else y += gap * (1 - Math.exp(-dt / (isPortrait() ? 0.06 : 0.1)));
    if (Math.abs(scrollY - y) < 0.3) y = scrollY;
    else loop.kick(100);
    const still = 1 - clamp(Math.abs(gap) / 120);
    const ease = 1 - Math.exp(-dt / 0.15);
    lean.x += (aim.x * still - lean.x) * ease;
    lean.y += (aim.y * still - lean.y) * ease;
    if (now <= until && draw(y, dt, now)) loop.kick(100);
  };
  requestAnimationFrame(tick);
  return loop;
}
