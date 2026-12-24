// A component's page on 21st.dev, whatever form its link takes (SPEC §21, added 2026-12-24), so one component is never
// saved twice under two links. Pure: no Node APIs, so the MCP server can use it.

const PAGE = [
  /^\/@([^/]+)\/components\/([^/]+)/i, // https://21st.dev/@author/components/name
  /^\/community\/components\/([^/]+)\/([^/]+)/i, // https://21st.dev/community/components/author/name/demo
];

const on21st = (u: URL) => u.hostname === "21st.dev" || u.hostname === "www.21st.dev";

/** "author/name" (lowercase) for a component's page on 21st.dev, or null for any other link. */
export function component21stKey(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (!on21st(u)) return null;
    for (const re of PAGE) {
      const m = u.pathname.match(re);
      if (m) return `${decodeURIComponent(m[1])}/${decodeURIComponent(m[2])}`.toLowerCase();
    }
  } catch {
    // not a link
  }
  return null;
}

/** Any page on 21st.dev: a component, a template, or a section of a real company's site. */
export function is21stPage(url: string | null | undefined): boolean {
  try {
    return !!url && on21st(new URL(url));
  } catch {
    return false;
  }
}

/** Two links to one page: the same component on 21st.dev, else the same host and path (www, a trailing slash aside). */
export function samePage(a: string, b: string): boolean {
  const ka = component21stKey(a);
  if (ka) return ka === component21stKey(b);
  const norm = (u: string) => {
    const x = new URL(u);
    return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "")}`.toLowerCase();
  };
  try {
    return norm(a) === norm(b);
  } catch {
    return false;
  }
}
