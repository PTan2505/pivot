import { describe, expect, it } from "vitest";
import { normalisePageStyle, pageStyleLines, toHex } from "../src/page-style";

const raw = {
  loaded: ['"Inter Display"', "Söhne"],
  heading: { stack: '"Inter Display", Inter, system-ui, sans-serif', size: 56, weight: 600, lineHeight: 60 },
  body: { stack: "Söhne, -apple-system, sans-serif", size: 16, weight: 400, lineHeight: 24 },
  ui: { stack: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif", size: 14, weight: 500, lineHeight: 0 },
  sizes: [
    [16, 900],
    [56, 40],
    [14, 300],
    [6, 5000],
  ],
  background: "rgb(11, 11, 15)",
  textColors: [
    ["rgb(244, 241, 234)", 900],
    ["rgba(244, 241, 234, 0.6)", 300],
  ],
  fills: [
    ["rgb(12, 12, 16)", 999999],
    ["rgb(255, 90, 31)", 4000],
    ["rgb(254, 92, 33)", 3000],
    ["rgba(0, 0, 0, 0)", 99999],
    ["rgb(26, 26, 34)", 6000],
  ],
  radii: [
    [12, 30],
    [-1, 10],
    [4, 2],
  ],
  surfaces: { shadow: 1, border: 5, both: 0, cards: 6 },
  sectionPadding: [
    [96, 6],
    [8, 40],
  ],
};

describe("a captured page's style", () => {
  it("names web fonts by the family the page loaded, and system fonts by their first name", () => {
    const s = normalisePageStyle(raw, new Date("2026-12-13T00:00:00Z"))!;
    expect(s.fonts.heading).toEqual({ family: "Inter Display", webFont: true, size: 56, weight: 600, lineHeight: 60 });
    expect(s.fonts.body).toMatchObject({ family: "Söhne", webFont: true });
    // a stack of system fonts only: the first named one, marked as a system font
    expect(s.fonts.ui).toMatchObject({ family: "system-ui", webFont: false });
    expect(s.fontNames).toBe("Inter Display, Söhne, system-ui");
  });

  it("ranks colours by use, merges near ones, and leaves out the background and text colours", () => {
    const s = normalisePageStyle(raw)!;
    expect(s.colors.background).toBe("#0b0b0f");
    expect(s.colors.text).toBe("#f4f1ea");
    // #0c0c10 is the background; #fe5c21 merges into #ff5a1f; a transparent fill is dropped
    expect(s.colors.accents).toEqual(["#ff5a1f", "#1a1a22"]);
  });

  it("takes the widest fill as the background when the page paints body and html transparent", () => {
    const s = normalisePageStyle({ ...raw, background: "" })!;
    expect(s.colors.background).toBe("#0c0c10");
    expect(s.colors.accents).toEqual(["#ff5a1f", "#1a1a22"]);
  });

  it("keeps the type scale, radii, surfaces and section padding that matter", () => {
    const s = normalisePageStyle(raw)!;
    expect(s.typeScale).toEqual([56, 16, 14]);
    expect(s.radii).toEqual(["12px", "pill", "4px"]);
    expect(s.surfaces).toBe("border");
    expect(s.sectionPadding).toEqual([96]);
  });

  it("refuses what a page could make up: wrong types, huge values, long strings", () => {
    expect(normalisePageStyle(null)).toBeNull();
    expect(normalisePageStyle("nope")).toBeNull();
    const s = normalisePageStyle({
      loaded: [42],
      heading: { stack: `${"A".repeat(500)}, serif`, size: 1e9, weight: -5, lineHeight: "x" },
      sizes: [
        ["16", 1],
        [16, -1],
        [20, 5],
      ],
      background: "url(javascript:alert(1))",
      fills: [
        ["rgb(255, 0, 0)", 10],
        [{}, 5],
      ],
      radii: [[5000, 3]],
      surfaces: { shadow: "a" },
    })!;
    expect(s.fonts.heading?.family).toHaveLength(80);
    expect(s.fonts.heading).toMatchObject({ size: 400, weight: 0, lineHeight: 0 });
    expect(s.typeScale).toEqual([20]);
    // an unreadable background falls back to the widest fill
    expect(s.colors.background).toBe("#ff0000");
    expect(s.colors.accents).toEqual([]);
    expect(s.radii).toEqual([]);
    expect(s.surfaces).toBe("flat");
  });

  it("reads CSS colours as hex", () => {
    expect(toHex("rgb(255, 90, 31)")).toBe("#ff5a1f");
    expect(toHex("rgba(255, 90, 31, 0.8)")).toBe("#ff5a1f");
    expect(toHex("rgb(255 90 31 / 40%)")).toBeNull();
    expect(toHex("rgba(0, 0, 0, 0)")).toBeNull();
    expect(toHex("#AbCdEf")).toBe("#abcdef");
    expect(toHex("red")).toBeNull();
  });

  it("gives an agent one line per part", () => {
    const lines = pageStyleLines({
      ...normalisePageStyle(raw, new Date("2026-12-13T00:00:00Z"))!,
      colorScheme: "dark",
    });
    expect(lines[0]).toBe("Headings: Inter Display 56px/60 600 (web font)");
    expect(lines).toContain("Colours: background #0b0b0f, text #f4f1ea, accents #ff5a1f, #1a1a22");
    expect(lines.at(-1)).toBe("Read on 2026-12-13 from the desktop capture, dark scheme.");
  });
});
