"use client";

/**
 * A Back button that goes back. A plain link adds a page to the history instead, so two such buttons send the user
 * round in a circle: the item, its full screen, the item, its full screen…
 *
 * The browser's own list of visited pages (the Navigation API) says where Back leads. Without it, or when the page was
 * opened by a link, these return false and the button follows its link.
 */
interface VisitedPages {
  entries(): { url: string | null }[];
  currentEntry: { index: number } | null;
}

/** Goes to the nearest earlier page that isn't passed over by `skip`, when that page is the one asked for. */
export function stepBackTo(isIt: (url: URL) => boolean, skip: (url: URL) => boolean = () => false): boolean {
  const visited = (window as { navigation?: VisitedPages }).navigation;
  const now = visited?.currentEntry?.index ?? -1;
  const pages = visited?.entries() ?? [];
  for (let i = now - 1; i >= 0; i--) {
    const url = new URL(pages[i].url ?? "about:blank");
    if (skip(url)) continue;
    if (!isIt(url)) return false;
    window.history.go(i - now);
    return true;
  }
  return false;
}
