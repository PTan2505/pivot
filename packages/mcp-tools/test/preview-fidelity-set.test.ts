// The preview fidelity regression set (scripts/qa/preview-fidelity): how it judges a build, and that its fixtures are
// components PIVOT accepts, each mutation differing from the base by its one fault. The builds themselves run on a
// scratch PIVOT (run.mjs), not here.
import { componentInput } from "@pivot/core/components";
import { fidelityReasons } from "@pivot/core/fidelity";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain JavaScript modules, outside this package
import { compareReport, libraryEntry, normalizeSignals } from "../../../scripts/qa/preview-fidelity/compare.mjs";
// @ts-expect-error plain JavaScript module, outside this package
import { CASES, NO_SIGNALS, caseInput } from "../../../scripts/qa/preview-fidelity/fixtures.mjs";
import library from "../../../scripts/qa/preview-fidelity/library.json";

const SINCE = "2026-12-10T00:00:00.000Z";
const signals = (s = {}) => ({ errors: [], blocked: [], unstyled: [], undefinedVars: [], empty: false, ...s });
const preview = (f: Record<string, unknown> = {}, p: Record<string, unknown> = {}) => ({
  status: "ready",
  fidelity: {
    verdict: "clean",
    reasons: [],
    signals: signals(),
    checkedAt: "2026-12-10T01:00:00.000Z",
    images: { pivot: "a1", reference: "a2" },
    ...f,
  },
  ...p,
});
const CLEAN = { verdict: "clean", signals: NO_SIGNALS };

describe("compareReport", () => {
  it("passes a build that matches", () => {
    expect(compareReport(CLEAN, preview(), { since: SINCE })).toEqual([]);
  });

  it("fails a build that didn't finish, or has no report", () => {
    expect(compareReport(CLEAN, preview({}, { status: "failed", error: "npm refused" }))).toEqual([
      "the build failed: npm refused",
    ]);
    expect(compareReport(CLEAN, { status: "ready" })).toEqual(["the build has no fidelity report"]);
    expect(compareReport(CLEAN, undefined)).toEqual(["no preview state"]);
  });

  it("fails a report from before this run", () => {
    expect(compareReport(CLEAN, preview({ checkedAt: "2026-12-09T23:00:00.000Z" }), { since: SINCE })).toEqual([
      "the report is older than this run",
    ]);
  });

  it("names each signal that differs, with what it expected", () => {
    const got = preview({
      verdict: "check",
      signals: signals({ unstyled: ["bg-brand-9", "shadow-glow"], errors: ["boom", "again"] }),
    });
    expect(compareReport({ verdict: "check", signals: { ...NO_SIGNALS, unstyled: ["bg-brand-9"] } }, got)).toEqual([
      "errors 2, expected 0",
      "unstyled [bg-brand-9, shadow-glow], expected [bg-brand-9]",
    ]);
    expect(compareReport(CLEAN, got)[0]).toBe("verdict check, expected clean");
  });

  it("compares lists whatever their order, and refused hosts with their counts", () => {
    const got = preview({
      verdict: "check",
      signals: signals({
        blocked: [
          { host: "b.com", count: 1 },
          { host: "a.com", count: 2 },
        ],
      }),
    });
    const want = (blocked: unknown) => ({ verdict: "check", signals: { ...NO_SIGNALS, blocked } });
    expect(
      compareReport(
        want([
          { host: "a.com", count: 2 },
          { host: "b.com", count: 1 },
        ]),
        got,
      ),
    ).toEqual([]);
    expect(compareReport(want([{ host: "a.com", count: 1 }]), got)).toEqual([
      "blocked [a.com×2, b.com×1], expected [a.com×1]",
    ]);
  });

  it("lets the score move within the tolerance, and no further", () => {
    const want = { ...CLEAN, score: 0.7 };
    expect(compareReport(want, preview({ score: 0.75 }))).toEqual([]);
    expect(compareReport(want, preview({ score: 0.65 }))).toEqual([]);
    expect(compareReport(want, preview({ score: 0.76 }))).toEqual(["score 0.76, expected 0.7 ±0.05"]);
    expect(compareReport(want, preview())).toEqual(["no score, expected 0.7"]);
  });

  it("wants the check's pictures kept: PIVOT's always, 21st's for a library component", () => {
    expect(compareReport(CLEAN, preview({ images: undefined }))).toEqual(["PIVOT's picture of the check wasn't kept"]);
    expect(compareReport(CLEAN, preview({ images: { pivot: "a1" } }))).toEqual([]);
    expect(compareReport(CLEAN, preview({ images: { pivot: "a1" } }), { library: true })).toEqual([
      "21st's picture wasn't kept",
    ]);
  });
});

describe("libraryEntry", () => {
  it("keeps what the set compares", () => {
    const f = preview({ verdict: "check", score: 0.3, signals: signals({ errors: ["x"] }) }).fidelity;
    expect(libraryEntry({ providerId: 1, name: "A" }, f)).toEqual({
      providerId: 1,
      name: "A",
      verdict: "check",
      score: 0.3,
      signals: { ...NO_SIGNALS, errors: 1 },
    });
  });
});

describe("the fixtures", () => {
  const inputs = CASES.map((c: { slug: string }, i: number) => caseInput(c, i));

  it("are components PIVOT accepts, with distinct ids far from 21st's", () => {
    for (const input of inputs) expect(componentInput.safeParse(input).success).toBe(true);
    const ids = inputs.map((i: { providerId: number }) => i.providerId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Math.min(...ids)).toBeGreaterThan(900_000_000);
  });

  it("start with a clean base, and every mutation expects check with one kind of signal", () => {
    expect(CASES[0].slug).toBe("base");
    for (const c of CASES) {
      const kinds = Object.entries(normalizeSignals({ ...c.expect.signals, errors: Array(c.expect.signals.errors) }))
        .filter(([, v]) => (Array.isArray(v) ? v.length : v))
        .map(([k]) => k);
      if (c.expect.verdict === "clean") expect(kinds).toEqual([]);
      else {
        expect(c.expect.verdict).toBe("check");
        expect(kinds).toHaveLength(1);
        // the expected signal is one PIVOT words as a reason
        expect(fidelityReasons({ ...c.expect.signals, errors: Array(c.expect.signals.errors).fill("e") })).toHaveLength(
          1,
        );
      }
    }
  });

  it("keep the base's code in every mutation, plus only the fault", () => {
    const base = CASES[0].files.find((f: { role: string }) => f.role === "component").code;
    for (const c of CASES.slice(1)) {
      const code = c.files.find((f: { role: string }) => f.role === "component").code;
      const extra = code.split("\n").filter((l: string) => !base.includes(l.trim()));
      expect(extra.length, c.slug).toBeLessThan(8);
    }
  });
});

describe("library.json", () => {
  it("lists each saved component once, with what the set compares", () => {
    const ids = library.map((l) => l.providerId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const l of library) {
      expect(["clean", "check"]).toContain(l.verdict);
      expect(typeof l.score).toBe("number");
      expect(Object.keys(l.signals).sort()).toEqual(Object.keys(NO_SIGNALS).sort());
    }
  });
});
