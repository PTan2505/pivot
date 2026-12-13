import {
  MOCKUP_TWEAK_KINDS,
  MOCKUP_TWEAK_UNITS,
  type DesignFeedbackTweak,
  type DesignMockupTweak,
  type MockupTweakUnit,
} from "./types";

/**
 * Tweaks on a mockup version (docs/design-quality-plan.md, Phase 5): CSS custom properties the agent declares when it
 * saves a round, which the owner adjusts live in the full-screen view and sends as feedback. Pure functions, shared by
 * the server (checks what is saved and sent) and the page (shows and formats the values).
 */

export const MOCKUP_TWEAK_LIMITS = { perVersion: 12, label: 60 } as const;

export class TweakError extends Error {}

const NAME = /^--[a-zA-Z][a-zA-Z0-9_-]{0,62}$/;
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Four decimals at most, so 0.1 + 0.2 is written 0.3. */
export const roundTweak = (n: number) => Math.round(n * 1e4) / 1e4;

/** `#abc` or `#AABBCC` as `#aabbcc`; null for anything else (names, rgb(), alpha). */
export function hexColour(v: unknown): string | null {
  if (typeof v !== "string" || !HEX.test(v.trim())) return null;
  const h = v.trim().slice(1).toLowerCase();
  return `#${h.length === 3 ? [...h].map((c) => c + c).join("") : h}`;
}

/** A step that gives about 20 to 200 positions over the range: 1 for 0–32px, 0.01 for 0.8–1.2. */
export function defaultStep(min: number, max: number) {
  return roundTweak(10 ** Math.floor(Math.log10((max - min) / 20)));
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Checks and cleans the tweaks an agent declares on one version. `where` names the version in errors. */
export function normaliseTweaks(raw: unknown, where = "This version"): DesignMockupTweak[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new TweakError(`${where}: tweaks must be a list.`);
  if (raw.length > MOCKUP_TWEAK_LIMITS.perVersion)
    throw new TweakError(`${where}: at most ${MOCKUP_TWEAK_LIMITS.perVersion} tweaks.`);
  const seen = new Set<string>();
  return raw.map((t: Record<string, unknown>, i) => {
    const at = `${where}, tweak ${i + 1}`;
    if (!t || typeof t !== "object") throw new TweakError(`${at}: not an object.`);
    const name = String(t.name ?? "");
    if (!NAME.test(name)) throw new TweakError(`${at}: name must be a CSS custom property such as --card-radius.`);
    if (seen.has(name)) throw new TweakError(`${at}: ${name} is declared twice.`);
    seen.add(name);
    const label = String(t.label ?? "").trim();
    if (!label || label.length > MOCKUP_TWEAK_LIMITS.label)
      throw new TweakError(`${at}: a label of 1 to ${MOCKUP_TWEAK_LIMITS.label} characters.`);
    const kind = t.kind as DesignMockupTweak["kind"];
    if (!MOCKUP_TWEAK_KINDS.includes(kind)) throw new TweakError(`${at}: kind is length, number or color.`);
    if (kind === "color") {
      const value = hexColour(t.default);
      if (!value) throw new TweakError(`${at}: a color's default is a hex colour such as #ff6a13.`);
      return { name, label, kind, default: value };
    }
    const { min, max } = t;
    if (!finite(min) || !finite(max) || min >= max) throw new TweakError(`${at}: min and max are numbers, min < max.`);
    if (!finite(t.default) || t.default < min || t.default > max)
      throw new TweakError(`${at}: default is a number between min and max.`);
    const step = t.step === undefined || t.step === null ? defaultStep(min, max) : t.step;
    if (!finite(step) || step <= 0 || step > max - min)
      throw new TweakError(`${at}: step is a number above 0, no larger than the range.`);
    const out: DesignMockupTweak = { name, label, kind, min, max, step, default: t.default };
    if (kind === "length") {
      const unit = (t.unit ?? "px") as MockupTweakUnit;
      if (!MOCKUP_TWEAK_UNITS.includes(unit))
        throw new TweakError(`${at}: unit is one of ${MOCKUP_TWEAK_UNITS.join(", ")}.`);
      out.unit = unit;
    }
    return out;
  });
}

/** A value for a tweak written as CSS (`20px`, `1.1`, `#7c5cff`); null when it isn't valid for it. */
export function tweakValue(t: DesignMockupTweak, v: unknown): string | null {
  if (t.kind === "color") return hexColour(v);
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (!finite(n) || n < t.min! || n > t.max!) return null;
  return `${roundTweak(n)}${t.kind === "length" ? (t.unit ?? "px") : ""}`;
}

/** The version's own value, as CSS. */
export const tweakDefault = (t: DesignMockupTweak) => tweakValue(t, t.default)!;

/**
 * Checks the values the owner sends against the version's tweaks: each a declared tweak, once, valid for it and not its
 * default. Returns them with the label and the version's own value, in the order the version declares them.
 */
export function feedbackTweaks(declared: DesignMockupTweak[], given: unknown): DesignFeedbackTweak[] {
  if (given === undefined || given === null) return [];
  if (!Array.isArray(given)) throw new TweakError("tweaks must be a list.");
  const values = new Map<string, unknown>();
  for (const g of given as { name?: unknown; value?: unknown }[]) {
    const name = String(g?.name ?? "");
    if (values.has(name)) throw new TweakError(`${name} is sent twice.`);
    values.set(name, g?.value);
  }
  for (const name of values.keys())
    if (!declared.some((t) => t.name === name)) throw new TweakError(`This version has no tweak ${name}.`);
  return declared.flatMap((t) => {
    if (!values.has(t.name)) return [];
    const to = tweakValue(t, values.get(t.name));
    if (to === null)
      throw new TweakError(
        t.kind === "color"
          ? `${t.label}: a hex colour.`
          : `${t.label}: a number from ${t.min} to ${t.max}${t.kind === "length" ? (t.unit ?? "px") : ""}.`,
      );
    const from = tweakDefault(t);
    if (to === from) throw new TweakError(`${t.label} is unchanged.`);
    return [{ name: t.name, label: t.label, from, to }];
  });
}

/** "--card-radius 14px → 20px": one line per sent tweak, for the agent and the page. */
export const tweakLine = (t: DesignFeedbackTweak) => `${t.name} ${t.from} → ${t.to}`;
