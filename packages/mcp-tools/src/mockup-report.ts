import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

// The report plugin/skills/design/scripts/mockup-check.mjs leaves beside a mockup (docs/pivot-skills-plan.md, Phase 1).
// save_design_mockups reads it, so a round can't reach the owner unchecked: agents forget a step that only the skill
// asks for. The report proves nothing against an agent that forges it; it is there to catch forgetting, not cheating.

export interface CheckedMockup {
  /** Errors left open on purpose, each with its reason. */
  accepted: { rule: string; what: string; reason: string }[];
  /** Things to look at the script can't decide. */
  warnings: number;
  /** Why the check couldn't run (no Chromium…): the version is saved, and the owner is told. */
  unverified?: string;
  /** What an interactive version's walk had no time for. */
  notWalked?: string[];
  /** Pages whose controls were pressed on an earlier draft only: they open the same since (--page). */
  earlier?: string[];
}

interface Report {
  tool?: unknown;
  files?: unknown;
  interactive?: unknown;
  quick?: unknown;
  failed?: unknown;
  findings?: unknown;
  walked?: unknown;
}

const MAX_REPORT = 5 * 1024 * 1024;
const sha256 = (data: Buffer) => crypto.createHash("sha256").update(data).digest("hex");
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Reads the report of one version. Returns what it says, or why the version can't be saved yet. */
export async function readCheck(file: string, interactive: boolean): Promise<CheckedMockup | { problem: string }> {
  const reportPath = `${file}.check.json`;
  let report: Report;
  try {
    const st = await fs.lstat(reportPath);
    if (!st.isFile() || st.size > MAX_REPORT) throw new Error("not a report");
    report = JSON.parse(await fs.readFile(reportPath, "utf8")) as Report;
  } catch {
    return { problem: "it hasn't been checked" };
  }
  const files = report.files && typeof report.files === "object" ? Object.entries(report.files) : [];
  if (report.tool !== "mockup-check" || !files.some(([name]) => name === path.basename(file)))
    return { problem: "its check report can't be read" };
  // the page and every file of its folder it loaded, as they were when it was checked
  for (const [name, digest] of files) {
    const at = path.resolve(path.dirname(file), name);
    const now = await fs.readFile(at).catch(() => null);
    if (!now || sha256(now) !== digest) return { problem: `${name} changed after it was checked` };
  }
  if (typeof report.failed === "string") return { accepted: [], warnings: 0, unverified: str(report.failed, 300) };
  if (report.quick === true) return { problem: "it only had a quick check, where nothing is pressed" };
  if ((report.interactive === true) !== interactive)
    return {
      problem: interactive
        ? "it was checked without --interactive, so its screens behind a click weren't looked at"
        : "it was checked as interactive but is saved as static",
    };
  if (!Array.isArray(report.findings)) return { problem: "its check report can't be read" };
  const findings = report.findings as { rule?: unknown; level?: unknown; what?: unknown; accepted?: unknown }[];
  const errors = findings.filter((f) => f.level === "error");
  const open = errors.filter((f) => !str(f.accepted));
  if (open.length) {
    const first = open.slice(0, 4).map((f) => `${str(f.rule, 40)} (${str(f.what, 110)})`);
    return {
      problem: `${open.length} open error${open.length === 1 ? "" : "s"}: ${first.join("; ")}${open.length > 4 ? "; …" : ""}`,
    };
  }
  const walked = (report.walked ?? {}) as { complete?: unknown; left?: unknown; earlier?: unknown };
  const names = (v: unknown) => (Array.isArray(v) ? v.map((n) => str(n, 80)).filter(Boolean) : []);
  const left = names(walked.left);
  const earlier = names(walked.earlier);
  return {
    ...(walked.complete === false ? { notWalked: left } : {}),
    ...(earlier.length ? { earlier } : {}),
    accepted: errors.map((f) => ({ rule: str(f.rule, 40), what: str(f.what, 110), reason: str(f.accepted) })),
    warnings: findings.filter((f) => f.level === "warning").length,
  };
}

/** What the save's result says about the round's checks, for the agent to pass on to the owner. */
export function checkLines(checks: CheckedMockup[]): string[] {
  const n = (i: number) => `version ${i + 1}`;
  const accepted = [...new Set(checks.flatMap((c, i) => c.accepted.map((a) => `${n(i)}, ${a.rule}: ${a.reason}`)))];
  const partly = checks.flatMap((c, i) =>
    c.notWalked
      ? [
          `${n(i)}: ${c.notWalked.length} left${c.notWalked.length ? `, such as "${c.notWalked.slice(0, 3).join('", "')}"` : ""}`,
        ]
      : [],
  );
  const earlier = checks.flatMap((c, i) => (c.earlier ? [`${n(i)}: page ${c.earlier.join(", page ")}`] : []));
  const unverified = checks.flatMap((c, i) => (c.unverified ? [`${n(i)} (${c.unverified})`] : []));
  return [
    unverified.length
      ? `NOT CHECKED, the check couldn't run: ${unverified.join("; ")}. Say so to the user, and look at these versions yourself at every width.`
      : "",
    partly.length
      ? `ONLY PARTLY CHECKED, the time ran out before every control was pressed (${partly.join("; ")}). Run the check again with --minutes, or try those by hand; tell the user what nobody has tried.`
      : "",
    earlier.length
      ? `Pressed on an earlier draft, not again (they open the same): ${earlier.join("; ")}. If this round changed what one of them does, run the check with --page for it and save again.`
      : "",
    accepted.length ? `Errors left on purpose; tell the user each one: ${accepted.join("; ")}.` : "",
  ].filter(Boolean);
}
