// Which screenshots of a saved design show the code it holds now. When its code is replaced, the ones taken before are
// kept and marked (`meta.myDesign.earlierShots`), never deleted. No imports but types: the web app and the MCP server
// use it too.
import type { AssetDTO, MyDesignMeta } from "./types";

/** A design's screenshots in the order they were added: of its code as it is now, and of code since replaced. */
export function designShots<A extends Pick<AssetDTO, "id" | "role">>(
  assets: A[],
  meta: Record<string, unknown> | null | undefined,
): { current: A[]; earlier: A[] } {
  const marked = new Set((meta?.myDesign as MyDesignMeta | undefined)?.earlierShots ?? []);
  const shots = assets.filter((a) => a.role === "design-shot");
  return { current: shots.filter((a) => !marked.has(a.id)), earlier: shots.filter((a) => marked.has(a.id)) };
}

/**
 * The files without the screenshots of earlier code, for what leaves PIVOT. While the code has no screenshot of its own
 * yet, the earlier ones are all there is to show, so they stay.
 */
export function withoutEarlierShots<A extends Pick<AssetDTO, "id" | "role">>(
  assets: A[],
  meta: Record<string, unknown> | null | undefined,
): A[] {
  const { current, earlier } = designShots(assets, meta);
  return current.length ? assets.filter((a) => !earlier.includes(a)) : assets;
}
