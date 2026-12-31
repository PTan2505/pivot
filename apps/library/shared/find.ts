// One way to search and filter, for the page and for Claude Code.
import type { Card } from "./api";

type Findable = Pick<Card, "name" | "description" | "kind" | "type" | "colour" | "styles">;

const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
const wordsOf = (i: Findable) => words([i.name, i.description, i.kind, i.type, i.colour, ...i.styles].join(" "));

/** Every word has to start a word of the design's; "orange" doesn't find "arranged". */
export function matches(i: Findable, query: string): boolean {
  const all = wordsOf(i);
  return words(query).every((w) => all.some((a) => a.startsWith(w)));
}

const SMALL = new Set(
  "a an and app design designs for from in like me my of on our show that the to ui with".split(" "),
);

/**
 * For a sentence rather than a few words, which is how an agent asks: the designs that match all of it, or else the ones
 * that share the most of its words, best first (`close`).
 */
export function closest<T extends Findable>(items: T[], query: string): { found: T[]; close: boolean } {
  const exact = items.filter((i) => matches(i, query));
  if (exact.length) return { found: exact, close: false };
  const asked = words(query).filter((w) => w.length > 1 && !SMALL.has(w));
  const scored = items
    .map((i) => {
      const all = wordsOf(i);
      return {
        i,
        n: asked.filter((w) => all.some((a) => a.startsWith(w) || (a.length > 3 && w.startsWith(a)))).length,
      };
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);
  return { found: scored.map((x) => x.i), close: true };
}

export const FACETS = [
  { key: "type", label: "Type", of: (i: Findable) => [i.type] },
  { key: "colour", label: "Primary colour", of: (i: Findable) => [i.colour] },
  { key: "style", label: "Style", of: (i: Findable) => i.styles },
] as const;
export type FacetKey = (typeof FACETS)[number]["key"];
export type Picked = Partial<Record<FacetKey, string[]>>;

/** Values of one filter widen the list, filters together narrow it. */
export const kept = (i: Findable, picked: Picked) =>
  FACETS.every(({ key, of }) => !picked[key]?.length || of(i).some((v) => picked[key]!.includes(v)));
