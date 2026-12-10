// How the regression set (run.mjs) judges one build against what it expects. Pure, so it is tested on its own
// (packages/mcp-tools/test/preview-fidelity-set.test.mjs).

/** How far a library component's score may move before the set fails: the score only orders and explains. */
export const SCORE_TOLERANCE = 0.05;

const byHost = (a, b) => a.host.localeCompare(b.host);
const sorted = (xs) => [...xs].sort();

/** A report's signals as the set compares them: errors as a count, lists in a fixed order. */
export function normalizeSignals(s) {
  return {
    errors: s.errors.length,
    blocked: [...s.blocked].map(({ host, count }) => ({ host, count })).sort(byHost),
    unstyled: sorted(s.unstyled),
    undefinedVars: sorted(s.undefinedVars),
    empty: s.empty,
  };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const show = (v) =>
  Array.isArray(v) ? `[${v.map((x) => (typeof x === "object" ? `${x.host}×${x.count}` : x)).join(", ")}]` : String(v);

/**
 * What is wrong with a component's preview state (`meta.component.preview`) against `expect` ({ verdict, signals,
 * score? }), as plain lines; empty when it matches. `since`: the report must be from this run. `library`: it was
 * checked against 21st's image, so both pictures must be kept.
 */
export function compareReport(expect, preview, { since, library = false, tolerance = SCORE_TOLERANCE } = {}) {
  if (!preview) return ["no preview state"];
  if (preview.status !== "ready") return [`the build ${preview.status}${preview.error ? `: ${preview.error}` : ""}`];
  const f = preview.fidelity;
  if (!f) return ["the build has no fidelity report"];
  const out = [];
  if (since && !(f.checkedAt >= since)) out.push("the report is older than this run");
  if (f.verdict !== expect.verdict) out.push(`verdict ${f.verdict}, expected ${expect.verdict}`);
  const got = normalizeSignals(f.signals);
  const want = normalizeSignals({ ...expect.signals, errors: Array(expect.signals.errors).fill("") });
  for (const k of Object.keys(want))
    if (!same(got[k], want[k])) out.push(`${k} ${show(got[k])}, expected ${show(want[k])}`);
  if (expect.score !== undefined) {
    if (f.score === undefined) out.push(`no score, expected ${expect.score}`);
    else if (Math.abs(f.score - expect.score) > tolerance + 1e-9)
      out.push(`score ${f.score}, expected ${expect.score} ±${tolerance}`);
  }
  if (f.verdict !== "unknown" && !f.images?.pivot) out.push("PIVOT's picture of the check wasn't kept");
  if (library && f.verdict !== "unknown" && !f.images?.reference) out.push("21st's picture wasn't kept");
  return out;
}

/** library.json's entry for a component, from its report (for --update). */
export function libraryEntry(expect, f) {
  return {
    providerId: expect.providerId,
    name: expect.name,
    verdict: f.verdict,
    ...(f.score !== undefined ? { score: f.score } : {}),
    signals: normalizeSignals(f.signals),
  };
}
