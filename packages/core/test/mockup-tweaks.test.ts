// Tweaks on mockups (docs/design-quality-plan.md, Phase 5): what an agent may declare on a version, and what the owner
// may send back. Pure checks, shared by the server and the full-screen view.
import { describe, expect, it } from "vitest";
import {
  defaultStep,
  feedbackTweaks,
  hexColour,
  normaliseTweaks,
  tweakDefault,
  tweakLine,
  tweakValue,
} from "../src/mockup-tweaks";

const DECLARED = [
  { name: "--card-radius", label: "Card radius", kind: "length", min: 0, max: 32, default: 14 },
  { name: "--density", label: "Density", kind: "number", min: 0.8, max: 1.2, default: 1 },
  { name: "--accent", label: "Accent", kind: "color", default: "#FF6A13" },
];

describe("declared tweaks", () => {
  it("keeps valid ones with a unit and a sensible step, and cleans the colour", () => {
    const t = normaliseTweaks(DECLARED);
    expect(t[0]).toEqual({
      name: "--card-radius",
      label: "Card radius",
      kind: "length",
      min: 0,
      max: 32,
      step: 1,
      unit: "px",
      default: 14,
    });
    expect(t[1]).toMatchObject({ step: 0.01 });
    expect(t[1]).not.toHaveProperty("unit");
    expect(t[2]).toEqual({ name: "--accent", label: "Accent", kind: "color", default: "#ff6a13" });
    expect(normaliseTweaks(undefined)).toEqual([]);
  });

  it("refuses what PIVOT couldn't show or set", () => {
    const bad = (t: Record<string, unknown>, msg: RegExp) =>
      expect(() => normaliseTweaks([{ ...DECLARED[0], ...t }], "Version 2")).toThrow(msg);
    bad({ name: "card-radius" }, /Version 2, tweak 1: name must be a CSS custom property/);
    bad({ name: "--x;color:red" }, /custom property/);
    bad({ label: " " }, /a label/);
    bad({ kind: "angle" }, /kind is length, number or color/);
    bad({ min: 10, max: 10 }, /min < max/);
    bad({ default: 40 }, /default is a number between min and max/);
    bad({ step: 0 }, /step/);
    bad({ unit: "pt" }, /unit is one of/);
    expect(() => normaliseTweaks([{ ...DECLARED[2], default: "orange" }])).toThrow(/hex colour/);
    expect(() => normaliseTweaks([DECLARED[0], DECLARED[0]])).toThrow(/declared twice/);
    expect(() => normaliseTweaks(Array.from({ length: 13 }, (_, i) => ({ ...DECLARED[0], name: `--t${i}` })))).toThrow(
      /at most 12/,
    );
  });

  it("writes values as CSS, inside the range only", () => {
    const [radius, density, accent] = normaliseTweaks(DECLARED);
    expect(tweakValue(radius, 20)).toBe("20px");
    expect(tweakValue(radius, "20")).toBe("20px");
    expect(tweakValue(radius, 33)).toBeNull();
    expect(tweakValue(density, 0.1 + 0.9)).toBe("1");
    expect(tweakValue(accent, "#abc")).toBe("#aabbcc");
    expect(tweakValue(accent, "red")).toBeNull();
    expect(tweakDefault(radius)).toBe("14px");
    expect(hexColour(" #7C5CFF ")).toBe("#7c5cff");
    expect(defaultStep(40, 96)).toBe(1);
    expect(defaultStep(0, 3)).toBe(0.1);
  });
});

describe("sent tweaks", () => {
  const declared = normaliseTweaks(DECLARED);

  it("come back in the version's order with its own value, as CSS", () => {
    const sent = feedbackTweaks(declared, [
      { name: "--accent", value: "#7C5CFF" },
      { name: "--card-radius", value: 20 },
    ]);
    expect(sent).toEqual([
      { name: "--card-radius", label: "Card radius", from: "14px", to: "20px" },
      { name: "--accent", label: "Accent", from: "#ff6a13", to: "#7c5cff" },
    ]);
    expect(sent.map(tweakLine)).toEqual(["--card-radius 14px → 20px", "--accent #ff6a13 → #7c5cff"]);
  });

  it("refuse a tweak the version doesn't have, a value outside it, the same value, or one sent twice", () => {
    expect(() => feedbackTweaks(declared, [{ name: "--gap", value: 4 }])).toThrow(/no tweak --gap/);
    expect(() => feedbackTweaks(declared, [{ name: "--card-radius", value: 64 }])).toThrow(/from 0 to 32px/);
    expect(() => feedbackTweaks(declared, [{ name: "--card-radius", value: 14 }])).toThrow(/unchanged/);
    expect(() => feedbackTweaks(declared, [{ name: "--accent", value: "url(x)" }])).toThrow(/hex colour/);
    expect(() =>
      feedbackTweaks(declared, [
        { name: "--density", value: 1.1 },
        { name: "--density", value: 0.9 },
      ]),
    ).toThrow(/sent twice/);
  });
});
