"use client";

/**
 * The list an item was opened from, so its page can lead back to it and step to the one before or after. Kept for the
 * tab (sessionStorage), so a reload keeps it.
 */
export interface LastList {
  href: string;
  label: string;
  ids: string[];
}

const KEY = "pivot-last-list";

export function rememberList(list: LastList) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // no storage: the item's page falls back to its type's list
  }
}

export function lastListWith(id: string): LastList | null {
  try {
    const list = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as LastList | null;
    return list?.ids?.includes(id) ? list : null;
  } catch {
    return null;
  }
}

/** The last page that wasn't an item's own: when it is the list, Back can be the browser's, which keeps the scroll. */
let page = "";
export const trackPage = (pathname: string) => {
  if (!pathname.startsWith("/r/")) page = pathname;
};
export const cameFrom = (href: string) => page !== "" && href.split("?")[0] === page;
