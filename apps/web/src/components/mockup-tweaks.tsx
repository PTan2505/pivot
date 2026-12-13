"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { hexColour, roundTweak, tweakDefault, tweakValue } from "@pivot/core/mockup-tweaks";
import type { DesignMockupTweak } from "@pivot/core/types";
import { cn } from "@/lib/utils";

/**
 * Tweaks on a mockup version (docs/design-quality-plan.md, Phase 5): the values the agent declared, as filled-bar
 * sliders and colour fields in the full-screen drawer. Moving one sets the custom property on the frame's root at once
 * (`applyTweaks`); the values live in the version's feedback draft, so they show in Feedback as tweak notes and go to
 * Claude with Send to Claude. Nothing stored changes, and an approval still binds the stored version.
 */

/** name → the value as CSS (`20px`), only for values that differ from the version's own. */
export type TweakValues = Record<string, string>;

/** Sets the draft's values on the frame's root and clears the version's other tweaks (the page's own values return). */
export function applyTweaks(frame: HTMLIFrameElement | null, tweaks: DesignMockupTweak[], values: TweakValues) {
  const root = frame?.contentDocument?.documentElement;
  if (!root) return;
  const set = tweakProperties(tweaks, values);
  for (const t of tweaks) {
    if (set[t.name]) root.style.setProperty(t.name, set[t.name]);
    else root.style.removeProperty(t.name);
  }
}

/** The changed values as `name → CSS`, checked: what the frame's root gets. */
export const tweakProperties = (tweaks: DesignMockupTweak[], values: TweakValues | undefined) =>
  Object.fromEntries(changedTweaks(tweaks, values).map(({ tweak, value }) => [tweak.name, value]));

/** The values the draft holds for this version's tweaks, checked again (a draft may outlive a round's tweaks). */
export function changedTweaks(tweaks: DesignMockupTweak[], values: TweakValues | undefined) {
  return tweaks.flatMap((t) => {
    const v = values?.[t.name];
    const n = v === undefined || t.kind === "color" ? undefined : parseFloat(v);
    const ok = v === undefined ? null : t.kind === "color" ? hexColour(v) : tweakValue(t, n);
    // value is the CSS the page gets; sent is what the feedback API takes (a number, or the hex for a colour)
    return ok && ok !== tweakDefault(t) ? [{ tweak: t, value: ok, sent: t.kind === "color" ? ok : n! }] : [];
  });
}

const RESET_MS = 200;

function TweakRow({
  tweak: t,
  value,
  onChange,
}: {
  tweak: DesignMockupTweak;
  /** The draft's value, or undefined for the version's own. */
  value: string | undefined;
  onChange: (value: string | null) => void;
}) {
  const id = useId();
  const own = tweakDefault(t);
  const current = value ?? own;
  const changed = value !== undefined && value !== own;
  // the fill moves on a transition only while a reset runs: dragging and keys follow at once (M1, M3)
  const [resetting, setResetting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const reset = () => {
    setResetting(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setResetting(false), RESET_MS);
    onChange(null);
    // the button hides once the value is back: keep the keyboard on this row's control
    document.getElementById(t.kind === "color" ? `${id}-value` : id)?.focus();
  };
  const set = (v: string | null) => {
    setResetting(false);
    onChange(v === null || v === own ? null : v);
  };
  // the typed value, kept while the field has focus and checked when it leaves it
  const [typed, setTyped] = useState<string | null>(null);
  const unit = t.kind === "length" ? (t.unit ?? "px") : "";
  const commit = () => {
    if (typed === null) return;
    const v =
      t.kind === "color"
        ? hexColour(/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(typed.trim()) ? `#${typed.trim()}` : typed)
        : tweakValue(t, typed.trim().replace(new RegExp(`${unit}$`), ""));
    if (v) set(v);
    setTyped(null);
  };
  // the bar takes the pointer itself: a press anywhere sets the value there, and a drag follows it (a native range
  // only drags by its thumb on iOS, and its thumb travels inset from the ends). A touch waits for its first move, so a
  // vertical swipe that starts on the bar scrolls the sheet (`touch-pan-y` cancels the pointer) and changes nothing.
  const bar = useRef<HTMLDivElement>(null);
  const atX = (x: number) => {
    const r = bar.current!.getBoundingClientRect();
    const at = t.min! + Math.min(1, Math.max(0, (x - r.left) / r.width)) * (t.max! - t.min!);
    return tweakValue(t, roundTweak(t.min! + Math.round((at - t.min!) / t.step!) * t.step!));
  };
  const pointer = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest("button, input:not([type=range])")) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      document.getElementById(id)?.focus({ preventScroll: true });
      if (e.pointerType !== "touch") {
        e.preventDefault();
        set(atX(e.clientX));
      }
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) set(atX(e.clientX));
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      if (e.pointerType === "touch") set(atX(e.clientX));
      e.currentTarget.releasePointerCapture(e.pointerId);
    },
  };
  const shown = typed ?? (t.kind === "color" ? current : String(parseFloat(current)));
  const field = (
    <input
      id={`${id}-value`}
      aria-label={`${t.label} value`}
      spellCheck={false}
      value={shown}
      // as wide as its text: the rest of the bar stays the slider's
      style={{ width: `calc(${Math.max(shown.length, 2)}ch + 0.5rem)` }}
      onChange={(e) => setTyped(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape" && typed !== null) {
          e.stopPropagation();
          setTyped(null);
        }
      }}
      className={cn(
        "relative z-10 min-w-0 rounded-md bg-transparent px-1 text-right font-mono text-[12px] tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-accent-text focus-visible:outline-solid",
        changed ? "text-ink" : "text-ink-muted",
      )}
    />
  );
  const resetButton = (
    <button
      type="button"
      aria-label={`Reset ${t.label} to ${own}`}
      onClick={reset}
      // the space stays when hidden, so nothing moves when it appears
      className={cn(
        "relative z-10 grid size-6 shrink-0 place-items-center rounded-full text-ink-muted outline-none hover:bg-surface-raised hover:text-ink focus-visible:outline-2 focus-visible:outline-accent-text focus-visible:outline-solid [@media(pointer:coarse)]:size-9",
        !changed && "invisible",
      )}
    >
      <RotateCcw className="size-3.5" aria-hidden />
    </button>
  );
  const n = parseFloat(current);
  const p = t.kind === "color" ? 0 : Math.min(1, Math.max(0, (n - t.min!) / (t.max! - t.min!)));
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2 px-0.5">
        <span className="flex min-w-0 items-center gap-1.5">
          <label
            htmlFor={t.kind === "color" ? `${id}-value` : id}
            className={cn("truncate text-[13px]", changed ? "text-ink" : "text-ink-secondary")}
          >
            {t.label}
          </label>
          {/* M2: the changed mark fades and scales in, and out again when the value returns */}
          <span
            aria-hidden
            data-on={changed}
            className="size-1.5 shrink-0 [scale:0.6] rounded-full bg-accent-text opacity-0 transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-[on=true]:[scale:1] data-[on=true]:opacity-100 motion-reduce:[scale:1]"
          />
          {changed && <span className="sr-only">(changed)</span>}
        </span>
        <span className="truncate font-mono text-[12px] text-ink-subtle">{t.name}</span>
      </div>
      {t.kind === "color" ? (
        <div className="flex h-[34px] items-center gap-2 rounded-[10px] bg-canvas pr-1.5 pl-2 [@media(pointer:coarse)]:h-11">
          {/* the whole empty bar opens the picker, not only the swatch */}
          <label className="relative flex h-full flex-1 cursor-pointer items-center rounded-[8px] has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-accent-text has-[input:focus-visible]:outline-solid">
            <span
              aria-hidden
              className="size-[18px] shrink-0 rounded-[5px] shadow-[inset_0_0_0_1px_rgb(255_238_222/0.28)]"
              style={{ background: current }}
            />
            <input
              type="color"
              aria-label={`${t.label}: pick a colour`}
              value={current}
              onChange={(e) => set(hexColour(e.target.value))}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            />
          </label>
          {field}
          {resetButton}
        </div>
      ) : (
        <div
          ref={bar}
          {...pointer}
          className="relative flex h-[34px] cursor-ew-resize touch-pan-y items-center overflow-hidden rounded-[10px] bg-canvas pr-1.5 has-[input[type=range]:focus-visible]:outline-2 has-[input[type=range]:focus-visible]:outline-offset-2 has-[input[type=range]:focus-visible]:outline-accent-text has-[input[type=range]:focus-visible]:outline-solid [@media(pointer:coarse)]:h-11"
        >
          {/* the fill is the track's width, moved with transform: it follows the value on the same frame */}
          <span
            aria-hidden
            className={cn(
              "absolute inset-0 bg-divider after:absolute after:inset-y-[7px] after:right-0 after:w-0.5 after:rounded-full after:bg-ink-secondary/55",
              resetting &&
                "transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
            )}
            style={{ transform: `translateX(${(p - 1) * 100}%)` }}
          />
          <input
            id={id}
            type="range"
            min={t.min}
            max={t.max}
            step={t.step}
            value={Number.isFinite(n) ? n : (t.default as number)}
            aria-valuetext={`${roundTweak(n)}${unit ? ` ${unit}` : ""}`}
            aria-describedby={`${id}-default`}
            onChange={(e) => set(tweakValue(t, e.target.value))}
            // keys and screen readers only: the bar handles the pointer
            className="pointer-events-none absolute inset-0 size-full opacity-0"
          />
          <span id={`${id}-default`} className="sr-only">
            Default {own}
          </span>
          <span className="flex-1" />
          {field}
          {unit && (
            <span aria-hidden className="relative -ml-1 font-mono text-[12px] text-ink-muted">
              {unit}
            </span>
          )}
          {resetButton}
        </div>
      )}
    </div>
  );
}

/**
 * The drawer's Tweaks section, between View and Feedback. `canSend` is false outside exploring: the values still show
 * on the page, but they can't go to Claude.
 */
export function TweaksSection({
  tweaks,
  values,
  onChange,
  canSend,
}: {
  tweaks: DesignMockupTweak[];
  values: TweakValues | undefined;
  onChange: (fn: (values: TweakValues) => TweakValues) => void;
  canSend: boolean;
}) {
  const changed = changedTweaks(tweaks, values);
  const [said, setSaid] = useState("");
  const saidTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(saidTimer.current), []);
  const section = useRef<HTMLElement>(null);
  return (
    <section ref={section} aria-labelledby="stage-tweaks">
      <div className="mb-2 flex min-h-6 items-center gap-2">
        <h3 id="stage-tweaks" className="text-[12px] font-medium tracking-[0.02em] text-ink-muted uppercase">
          Tweaks
        </h3>
        {changed.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onChange(() => ({}));
              setSaid("All tweaks reset");
              // cleared again, so a second Reset all is announced too
              clearTimeout(saidTimer.current);
              saidTimer.current = setTimeout(() => setSaid(""), 1000);
              // the button goes once nothing is changed: keep the keyboard in the section
              section.current?.querySelector<HTMLElement>("input")?.focus();
            }}
            className="ml-auto rounded-full px-2 py-0.5 text-[12px] text-ink-secondary outline-none hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-accent-text focus-visible:outline-solid [@media(pointer:coarse)]:min-h-9 [@media(pointer:coarse)]:px-3"
          >
            Reset all
          </button>
        )}
      </div>
      <div className="flex flex-col gap-2.5">
        {tweaks.map((t) => (
          <TweakRow
            key={t.name}
            tweak={t}
            value={values?.[t.name]}
            onChange={(v) =>
              onChange((all) => {
                const next = { ...all };
                if (v === null) delete next[t.name];
                else next[t.name] = v;
                return next;
              })
            }
          />
        ))}
      </div>
      <p className="mt-2.5 text-[12px] text-ink-muted">
        {changed.length === 0
          ? "Claude declared these values: move one to see it on the page."
          : canSend
            ? `${changed.length} changed · they go to Claude with your feedback below.`
            : `${changed.length} changed · shown here only: this session isn't taking feedback.`}
      </p>
      <p role="status" className="sr-only">
        {said}
      </p>
    </section>
  );
}
