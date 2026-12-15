// What PIVOT can tell about a skill without asking anyone: its label from its name, and its name and description
// from SKILL.md's frontmatter. Pure (no database, no disk), so the MCP server can use it too
// (docs/skill-stack-plan.md).
import type { SkillLabel } from "./types";

interface Rule {
  test: (name: string) => boolean;
  label: SkillLabel;
  reason: string;
}

const exact =
  (...names: string[]) =>
  (n: string) =>
    names.includes(n);
const prefix =
  (...ps: string[]) =>
  (n: string) =>
    ps.some((p) => n.startsWith(p));

/**
 * Skills PIVOT recognises by name. Anything else stays unclassified until Claude Code (/pivot:skills) or the owner
 * labels it: a guess from a description would put the wrong skill in a stack.
 */
const RULES: Rule[] = [
  { test: exact("ui-ux-pro-max"), label: "ux", reason: "UX structure, patterns and accessibility." },
  {
    test: (n) =>
      n === "design-taste-frontend" ||
      n.startsWith("design-taste-frontend-") ||
      exact(
        "gpt-taste",
        "stitch-design-taste",
        "frontend-design",
        "high-end-visual-design",
        "minimalist-ui",
        "industrial-brutalist-ui",
      )(n),
    label: "visual",
    reason: "Visual direction for a page.",
  },
  {
    test: exact("animate", "find-animation-opportunities", "improve-animations"),
    label: "motion",
    reason: "Decides what moves and how.",
  },
  { test: exact("impeccable"), label: "qa", reason: "Technical UI audit with a detector." },
  {
    test: (n) =>
      exact("copywriting", "copy-editing", "ux-copy", "humanizer", "tone-of-voice", "my-tone")(n) ||
      prefix("tone-of-voice-")(n),
    label: "copy",
    reason: "Writes or reviews the words on a page: headlines, CTAs, UI copy, voice.",
  },
  {
    test: (n) =>
      n.startsWith("gsap-") || exact("animation-vocabulary", "animation-performance", "review-animations")(n),
    label: "reference",
    reason: "Library or review reference, consulted by the workflow that names it.",
  },
  {
    test: (n) =>
      prefix("pivot-", "seo-", "claude-seo", "hyperframes", "last30days", "odin", "jira-")(n) ||
      exact("pivot", "seo", "find-skills")(n),
    label: "other",
    reason: "Not a design specialist.",
  },
];

/**
 * The label PIVOT's rules give a skill, or null when they don't know it. A plugin skill (`plugin:skill`) is matched by
 * its plugin first (pivot's own skills are never specialists), then by its own name.
 */
export function ruleLabel(name: string): { label: SkillLabel; reason: string } | null {
  const n = name.trim().toLowerCase();
  const [plugin, own] = n.includes(":") ? [n.slice(0, n.indexOf(":")), n.slice(n.indexOf(":") + 1)] : [null, n];
  for (const candidate of plugin ? [plugin, own] : [own]) {
    const rule = RULES.find((r) => r.test(candidate));
    if (rule && (candidate === own || rule.label === "other")) return { label: rule.label, reason: rule.reason };
  }
  return null;
}

const unquote = (v: string) => {
  const t = v.trim();
  if (t.length >= 2 && ((t[0] === '"' && t.at(-1) === '"') || (t[0] === "'" && t.at(-1) === "'"))) {
    const inner = t.slice(1, -1);
    return t[0] === "'" ? inner.replace(/''/g, "'") : inner.replace(/\\"/g, '"').replace(/\\n/g, "\n");
  }
  return t;
};

/**
 * `name` and `description` from a SKILL.md's frontmatter: plain, quoted and block (`>`, `|`) values. Enough for
 * skills, not a YAML parser; anything it can't read is left out.
 */
export function skillFrontmatter(content: string): { name?: string; description?: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content);
  if (!m) return {};
  const lines = m[1].split(/\r?\n/);
  const out: { name?: string; description?: string } = {};
  for (let i = 0; i < lines.length; i++) {
    const kv = /^(name|description):\s*(.*)$/.exec(lines[i]);
    if (!kv) continue;
    const [, key, raw] = kv;
    let value: string;
    if (/^[>|][+-]?$/.test(raw.trim())) {
      const block: string[] = [];
      while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || lines[i + 1].trim() === ""))
        block.push(lines[++i]);
      const parts = block.map((l) => l.trim());
      value = raw.trim().startsWith(">") ? parts.filter(Boolean).join(" ") : parts.join("\n").trim();
    } else {
      value = unquote(raw);
    }
    if (value) out[key as "name" | "description"] = value;
  }
  return out;
}
