// What the MCP server can see of the Claude Code session it serves: the folder the session was opened in (Claude Code
// starts the server there) and the git repos the design is for. Read locally; only a normalised remote (host/owner/name)
// and folder names go to PIVOT, never credentials from a remote URL (docs/design-projects-plan.md).
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { normaliseRemote, repoFrom } from "@pivot/core/design-repos";
import type { DesignRepo } from "@pivot/core/types";

/** The Claude Code session's folder (`PIVOT_WORKSPACE`, else the server's working folder); null for home or the root. */
export function sessionFolder(): string | null {
  const raw = process.env.PIVOT_WORKSPACE?.trim() || process.cwd();
  let p = path.resolve(raw);
  try {
    p = fs.realpathSync.native(p);
  } catch {
    return null;
  }
  let home = os.homedir();
  try {
    home = fs.realpathSync.native(home);
  } catch {
    // keep it
  }
  return p === path.parse(p).root || p === home ? null : p;
}

function git(cwd: string, args: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      "git",
      ["-C", cwd, ...args],
      { timeout: 5_000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" }, windowsHide: true },
      (err, stdout) => resolve(err ? null : stdout.trim()),
    );
  });
}

/** The repo a folder is in: its top folder, and its `origin` remote normalised (null without one). Null outside git. */
export async function repoAt(folder: string): Promise<{ top: string; remote: string | null } | null> {
  const top = await git(folder, ["rev-parse", "--show-toplevel"]);
  if (!top) return null;
  const url = await git(top, ["remote", "get-url", "origin"]);
  return { top, remote: url ? normaliseRemote(url) : null };
}

/**
 * The repos a design is for. Each of `repoPaths` (relative to the session's folder, or absolute) names the repo that
 * holds it: by its remote, or by its folder's name without one. Without `repoPaths`, the repo that holds the session's
 * folder, if any. A path that doesn't exist is skipped and reported.
 */
export async function reposFor(
  workspace: string | null,
  repoPaths?: string[],
): Promise<{ repos: DesignRepo[]; skipped: string[] }> {
  const repos: DesignRepo[] = [];
  const skipped: string[] = [];
  const add = (r: DesignRepo | null) => {
    if (r && !repos.some((x) => x.key === r.key)) repos.push(r);
  };
  if (!repoPaths?.length) {
    const here = workspace ? await repoAt(workspace) : null;
    if (here) add(repoFrom({ remote: here.remote, folder: path.basename(here.top) }));
    return { repos, skipped };
  }
  for (const given of repoPaths) {
    const p = path.resolve(workspace ?? process.cwd(), given);
    if (!fs.existsSync(p)) {
      skipped.push(given);
      continue;
    }
    const repo = await repoAt(fs.statSync(p).isDirectory() ? p : path.dirname(p));
    add(
      repo
        ? repoFrom({ remote: repo.remote, folder: path.basename(repo.top) })
        : repoFrom({ folder: path.basename(p) }),
    );
  }
  return { repos, skipped };
}
