// Pure helpers for grouping design sessions by project and repo (docs/design-projects-plan.md). The MCP server uses them
// to name the repos it finds on disk, and the app to check what it is sent and to sort sessions from before projects.
import type { DesignRepo } from "./types";

export const REPO_LIMITS = { repos: 12, key: 300, name: 100, project: 100 } as const;

const SEGMENT = /^[a-z0-9._~-]+$/;
const HOST = /^[a-z0-9.-]+$/;

/**
 * A git remote as `host/owner/name`, lowercase, without credentials, port, scheme or `.git`: the same repo cloned twice,
 * or over SSH and HTTPS, gives the same key. Null for a local path or anything that isn't a remote.
 */
export function normaliseRemote(url: string): string | null {
  const s = url.trim();
  if (!s || s.length > 1000 || /\s/.test(s)) return null;
  let host: string;
  let rest: string;
  const scp = /^(?:[^@/:]+@)?([^/:]+):(?!\/\/)(.+)$/.exec(s);
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    let u: URL;
    try {
      u = new URL(s);
    } catch {
      return null;
    }
    if (!/^(https?|ssh|git|git\+ssh|ssh\+git):$/.test(u.protocol)) return null;
    host = u.hostname;
    rest = u.pathname;
  } else if (scp) {
    host = scp[1];
    rest = scp[2];
  } else if (/^[a-z0-9-]+(\.[a-z0-9-]+)+\/[^/]/i.test(s)) {
    // already normalised: host/owner/name
    [host, rest] = [s.slice(0, s.indexOf("/")), s.slice(s.indexOf("/"))];
  } else return null;
  host = host.toLowerCase();
  const segments = rest
    .replace(/\/+$/, "")
    .replace(/\.git$/i, "")
    .split("/")
    .filter(Boolean)
    .map((x) => x.toLowerCase());
  if (!HOST.test(host) || segments.length < 1 || !segments.every((x) => SEGMENT.test(x))) return null;
  const key = `${host}/${segments.join("/")}`;
  return key.length > REPO_LIMITS.key ? null : key;
}

/** A display name: printable, trimmed, at most REPO_LIMITS.name characters. */
function cleanName(name: string, limit: number = REPO_LIMITS.name) {
  return name
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .trim()
    .slice(0, limit);
}

/** The repo a remote, or else a folder name, stands for; null when neither gives a name. */
export function repoFrom({ remote, folder }: { remote?: string | null; folder?: string | null }): DesignRepo | null {
  const key = remote ? normaliseRemote(remote) : null;
  if (key) return { key, name: key.split("/").at(-1)!, remote: key };
  const name = cleanName(folder ?? "");
  return name ? { key: `local:${name.toLowerCase()}`, name } : null;
}

/**
 * What the app accepts as a session's repos: each one either a normalised remote (its name is the remote's last part)
 * or `local:<name>`. Anything else is dropped; duplicates by key keep the first. Throws only for too many.
 */
export function cleanRepos(input: readonly { key?: unknown; name?: unknown; remote?: unknown }[]): DesignRepo[] {
  if (input.length > REPO_LIMITS.repos) throw new Error(`At most ${REPO_LIMITS.repos} repos per session.`);
  const out: DesignRepo[] = [];
  for (const r of input) {
    const remote =
      typeof r.remote === "string" ? r.remote : typeof r.key === "string" && !r.key.startsWith("local:") ? r.key : "";
    const local = typeof r.key === "string" && r.key.startsWith("local:") ? r.key.slice(6) : "";
    const repo = repoFrom({
      remote: remote || null,
      folder: remote ? null : typeof r.name === "string" ? r.name : local,
    });
    if (repo && !out.some((x) => x.key === repo.key)) out.push(repo);
  }
  return out;
}

/** Repos merged by key, the existing ones first. */
export function mergeRepos(existing: readonly DesignRepo[], added: readonly DesignRepo[]): DesignRepo[] {
  const out = [...existing];
  for (const r of added) if (!out.some((x) => x.key === r.key)) out.push(r);
  return out;
}

/** Folders inside a repo that name a part of it, not another repo: `rainbow/apps/web` is the rainbow repo. */
const INNER = new Set(["apps", "app", "packages", "src", "libs", "lib", "services", "web", "frontend", "backend"]);

/** One name from the old free text: letters, digits, dot, dash and underscore. */
const WORD = /^[A-Za-z0-9._-]+/;

/** Older names of a project. */
const ALIASES: Record<string, string> = { "stan-bag": "pivot" };

export interface PlacementGuess {
  /** The project's name, or null when the text gives none (the session stays Unsorted). */
  project: string | null;
  repos: DesignRepo[];
  /** True when the project was guessed from a lone repo name alone (`website` → viliha): a weaker guess. */
  fromRepoName?: boolean;
}

/**
 * Reads where an old session belongs from its free-text `targetProject`, as the agent typed it before projects:
 * `viliha/website` is the viliha project's website repo, `rainbow (apps/web/penguin) + peacock` the rainbow and peacock
 * repos, `pivot (…)` the pivot repo. Words in brackets describe and are skipped. A lone repo name (`website`) is placed
 * by `placeLoneRepos` once the other sessions are read. A guess only: the owner confirms it.
 */
export function guessPlacement(targetProject: string): PlacementGuess {
  const parts = topLevelParts(targetProject);
  let project: string | null = null;
  const repos: DesignRepo[] = [];
  for (const part of parts) {
    const head = WORD.exec(part)?.[0];
    if (!head) continue;
    const name = ALIASES[head.toLowerCase()] ?? head;
    const after = part.slice(head.length);
    const sub = /^\s*\/\s*([A-Za-z0-9._-]+)/.exec(after)?.[1];
    if (sub && !INNER.has(sub.toLowerCase())) {
      project ??= name;
      repos.push(repoFrom({ folder: ALIASES[sub.toLowerCase()] ?? sub })!);
    } else {
      project ??= name;
      repos.push(repoFrom({ folder: name })!);
    }
  }
  return { project: project ? cleanName(project, REPO_LIMITS.project) : null, repos: mergeRepos([], repos) };
}

/** The text split on top-level `+`, `&` and `,`, leaving what is inside brackets alone. */
function topLevelParts(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of text) {
    if (ch === "(" || ch === "[") depth++;
    else if ((ch === ")" || ch === "]") && depth > 0) depth--;
    if (depth === 0 && (ch === "+" || ch === "&" || ch === ",")) {
      parts.push(cur.trim());
      cur = "";
    } else if (depth === 0 && ch !== ")" && ch !== "]") cur += ch;
  }
  parts.push(cur.trim());
  return parts.filter(Boolean);
}

/**
 * A guess that is only a repo name (`website`, guessed as its own project) joins the one project another guess put a
 * repo of that name in (`viliha/website`). With no such project, or more than one, it stays as guessed.
 */
export function placeLoneRepos(guesses: PlacementGuess[]): PlacementGuess[] {
  const owners = new Map<string, Set<string>>();
  for (const g of guesses)
    if (g.project)
      for (const r of g.repos)
        if (r.name.toLowerCase() !== g.project.toLowerCase())
          owners.set(r.name.toLowerCase(), (owners.get(r.name.toLowerCase()) ?? new Set()).add(g.project));
  return guesses.map((g) => {
    const lone = g.project && g.repos.length === 1 && g.repos[0].name.toLowerCase() === g.project.toLowerCase();
    const owner = lone ? owners.get(g.project!.toLowerCase()) : undefined;
    return owner?.size === 1 ? { ...g, project: [...owner][0], fromRepoName: true } : g;
  });
}
