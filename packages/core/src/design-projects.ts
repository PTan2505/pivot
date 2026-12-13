// Projects and repos that design sessions are grouped by (docs/design-projects-plan.md, SPEC §17). A project is the
// folder a Claude Code session was opened in, named by the owner; a repo is known by its git remote.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "./db/client";
import { designProjectPaths, designProjects, designSessions } from "./db/schema";
import { guessPlacement, mergeRepos, placeLoneRepos, REPO_LIMITS } from "./design-repos";
import type { DesignProjectDTO, DesignRepo } from "./types";

export class DesignProjectError extends Error {}

/**
 * A folder as one string per folder: absolute, resolved through symlinks and with the case the disk has, so
 * `~/Projects/viliha` and `~/projects/viliha` are one project. A folder that doesn't exist (any more) is only resolved.
 * Null for what can't be a project's folder: a relative path, the root, or the home folder itself.
 */
export function canonicalFolder(input: string): string | null {
  if (!input || input.length > 1000 || input.includes("\0") || !path.isAbsolute(input)) return null;
  let p = path.resolve(input);
  try {
    p = fs.realpathSync.native(p);
  } catch {
    // gone or unreadable: keep the resolved path
  }
  if (p === path.parse(p).root) return null;
  let home = os.homedir();
  try {
    home = fs.realpathSync.native(home);
  } catch {
    // keep it as it is
  }
  return p === home ? null : p;
}

const cleanName = (name: string) =>
  name
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .trim()
    .slice(0, REPO_LIMITS.project);

/** The folder and every folder above it, nearest first, up to (not including) the root. */
function folderAndParents(p: string) {
  const out: string[] = [];
  for (let cur = p; cur !== path.dirname(cur); cur = path.dirname(cur)) out.push(cur);
  return out;
}

/**
 * The project a folder belongs to: the one that has the folder, else the one that has the nearest folder above it, so a
 * Claude Code session opened in `viliha/website` files under the project of `viliha`. Null when none has either.
 */
export async function findDesignProject(folder: string): Promise<{ id: string; name: string } | null> {
  const p = canonicalFolder(folder);
  if (!p) return null;
  const candidates = folderAndParents(p);
  const db = await getDb();
  const rows = await db
    .select({ id: designProjects.id, name: designProjects.name, path: designProjectPaths.path })
    .from(designProjectPaths)
    .innerJoin(designProjects, eq(designProjects.id, designProjectPaths.projectId))
    .where(inArray(designProjectPaths.path, candidates));
  const nearest = candidates.map((c) => rows.find((r) => r.path === c)).find(Boolean);
  return nearest ? { id: nearest.id, name: nearest.name } : null;
}

/**
 * The project of the folder a Claude Code session was opened in: the one that has the folder or the nearest folder above
 * it (findDesignProject), else a project with no folder yet and the folder's name (made from old sessions, case
 * ignored), which takes the folder, else a new project named after the folder. Null when the folder can't be one (see
 * canonicalFolder).
 */
export async function resolveDesignProject(folder: string): Promise<{ id: string; name: string } | null> {
  const p = canonicalFolder(folder);
  if (!p) return null;
  const found = await findDesignProject(p);
  if (found) return found;
  const db = await getDb();
  const name = cleanName(path.basename(p)) || "Untitled project";
  const [pathless] = await db
    .select({ id: designProjects.id, name: designProjects.name })
    .from(designProjects)
    .where(
      and(
        sql`lower(${designProjects.name}) = lower(${name})`,
        sql`not exists (select 1 from ${designProjectPaths} where ${designProjectPaths.projectId} = ${designProjects.id})`,
      ),
    )
    .orderBy(asc(designProjects.createdAt))
    .limit(1);
  const project =
    pathless ??
    (
      await db.insert(designProjects).values({ name }).returning({ id: designProjects.id, name: designProjects.name })
    )[0];
  // two sessions opening at once: the first to add the folder wins, and the other reads it
  await db.insert(designProjectPaths).values({ path: p, projectId: project.id }).onConflictDoNothing();
  return (await findDesignProject(p)) ?? project;
}

/** Every project with its folders, the repos its sessions are for and how many sessions it has, by name. */
export async function listDesignProjects(): Promise<DesignProjectDTO[]> {
  const db = await getDb();
  const projects = await db
    .select()
    .from(designProjects)
    .orderBy(asc(sql`lower(${designProjects.name})`));
  if (!projects.length) return [];
  const ids = projects.map((x) => x.id);
  const paths = await db
    .select()
    .from(designProjectPaths)
    .where(inArray(designProjectPaths.projectId, ids))
    .orderBy(asc(designProjectPaths.createdAt));
  const sessions = await db
    .select({ projectId: designSessions.projectId, repos: designSessions.repos })
    .from(designSessions)
    .where(inArray(designSessions.projectId, ids))
    .orderBy(desc(designSessions.updatedAt));
  return projects.map((x) => {
    const own = sessions.filter((s) => s.projectId === x.id);
    return {
      id: x.id,
      name: x.name,
      paths: paths.filter((p) => p.projectId === x.id).map((p) => p.path),
      repos: own.reduce<DesignRepo[]>((acc, s) => mergeRepos(acc, s.repos ?? []), []),
      sessionCount: own.length,
      createdAt: x.createdAt.toISOString(),
      updatedAt: x.updatedAt.toISOString(),
    };
  });
}

async function projectRow(id: string) {
  const db = await getDb();
  const [row] = await db.select().from(designProjects).where(eq(designProjects.id, id)).limit(1);
  return row ?? null;
}

/** A project with no folder, for old sessions the owner places by hand. */
export async function createDesignProject(name: string) {
  const clean = cleanName(name);
  if (!clean) throw new DesignProjectError("A project needs a name.");
  const db = await getDb();
  const [row] = await db.insert(designProjects).values({ name: clean }).returning();
  return { id: row.id, name: row.name };
}

/** The owner's name for a project ("ODIN" for the viliha folder); its folders and sessions stay. */
export async function renameDesignProject(id: string, name: string) {
  const clean = cleanName(name);
  if (!clean) throw new DesignProjectError("A project needs a name.");
  if (!(await projectRow(id))) throw new DesignProjectError(`No design project ${id}.`);
  const db = await getDb();
  await db.update(designProjects).set({ name: clean, updatedAt: new Date() }).where(eq(designProjects.id, id));
  return { id, name: clean };
}

/**
 * Moves one project's sessions and folders into another and removes the emptied one: the owner's way to say two
 * projects are the same (a folder opened under two names, or old sessions sorted apart). Nothing else is deleted.
 */
export async function mergeDesignProject(fromId: string, intoId: string) {
  if (fromId === intoId) throw new DesignProjectError("A project can't be merged into itself.");
  if (!(await projectRow(fromId))) throw new DesignProjectError(`No design project ${fromId}.`);
  if (!(await projectRow(intoId))) throw new DesignProjectError(`No design project ${intoId}.`);
  const db = await getDb();
  await db.update(designSessions).set({ projectId: intoId }).where(eq(designSessions.projectId, fromId));
  await db.update(designProjectPaths).set({ projectId: intoId }).where(eq(designProjectPaths.projectId, fromId));
  await db.delete(designProjects).where(eq(designProjects.id, fromId));
  await db.update(designProjects).set({ updatedAt: new Date() }).where(eq(designProjects.id, intoId));
  await adoptRemoteRepos(intoId);
  return { id: intoId };
}

/**
 * Removes a project that holds nothing: no session and no folder. It undoes a project made a moment ago by mistake (the
 * owner's Undo after placing old sessions in a new project); a project with a session or a folder is never removed.
 */
export async function deleteEmptyDesignProject(id: string) {
  if (!(await projectRow(id))) throw new DesignProjectError(`No design project ${id}.`);
  const db = await getDb();
  const [s] = await db
    .select({ id: designSessions.id })
    .from(designSessions)
    .where(eq(designSessions.projectId, id))
    .limit(1);
  const [p] = await db
    .select({ path: designProjectPaths.path })
    .from(designProjectPaths)
    .where(eq(designProjectPaths.projectId, id))
    .limit(1);
  if (s || p) throw new DesignProjectError("Only an empty project can be removed: it has sessions or folders.");
  await db.delete(designProjects).where(eq(designProjects.id, id));
}

/**
 * Places a session: its project (null: Unsorted) and, when given, its repos (replacing the list). The session's own
 * time doesn't change: placing it is filing, not work on the design.
 */
export async function placeDesignSession(
  sessionId: string,
  { projectId, repos }: { projectId: string | null; repos?: DesignRepo[] },
) {
  const db = await getDb();
  const [s] = await db.select({ id: designSessions.id }).from(designSessions).where(eq(designSessions.id, sessionId));
  if (!s) throw new DesignProjectError(`No design session ${sessionId}.`);
  if (projectId && !(await projectRow(projectId))) throw new DesignProjectError(`No design project ${projectId}.`);
  await db
    .update(designSessions)
    .set({ projectId, ...(repos ? { repos } : {}) })
    .where(eq(designSessions.id, sessionId));
  if (projectId) await adoptRemoteRepos(projectId);
}

/**
 * Within one project, a repo known only by folder name (`local:website`, from an old session's text) becomes the remote
 * repo of that name once a session brings one (`github.com/viliha/website`), so both show under one repo. A name two
 * remotes share is left alone.
 */
export async function adoptRemoteRepos(projectId: string) {
  const db = await getDb();
  const rows = await db
    .select({ id: designSessions.id, repos: designSessions.repos })
    .from(designSessions)
    .where(eq(designSessions.projectId, projectId));
  const byName = new Map<string, DesignRepo[]>();
  for (const r of rows.flatMap((x) => x.repos ?? []))
    if (r.remote) {
      const list = byName.get(r.name.toLowerCase()) ?? [];
      if (!list.some((x) => x.key === r.key)) byName.set(r.name.toLowerCase(), [...list, r]);
    }
  for (const row of rows) {
    const repos = row.repos ?? [];
    const next = mergeRepos(
      [],
      repos.map((r) => {
        const remotes = r.remote ? undefined : byName.get(r.name.toLowerCase());
        return remotes?.length === 1 ? remotes[0] : r;
      }),
    );
    if (JSON.stringify(next) !== JSON.stringify(repos))
      await db.update(designSessions).set({ repos: next }).where(eq(designSessions.id, row.id));
  }
}

export interface DesignPlacementSuggestion {
  sessionId: string;
  title: string;
  targetProject: string;
  /** The project PIVOT suggests by name, or null to leave it Unsorted. */
  project: string | null;
  /** The existing project of that name (case ignored), when there is one; otherwise placing it makes the project. */
  projectId: string | null;
  repos: DesignRepo[];
  /** The project was guessed from a repo name alone (`website` → viliha): the owner checks it before placing. */
  fromRepoName: boolean;
}

/**
 * Where the sessions without a project probably belong, read from their old free text (guessPlacement). Only a
 * suggestion: nothing is placed until the owner confirms it.
 */
export async function suggestDesignPlacements(): Promise<DesignPlacementSuggestion[]> {
  const db = await getDb();
  const all = await db
    .select({
      id: designSessions.id,
      title: designSessions.title,
      targetProject: designSessions.targetProject,
      projectId: designSessions.projectId,
    })
    .from(designSessions)
    .orderBy(desc(designSessions.updatedAt));
  // every session's text helps place a lone repo name, sorted or not
  const guesses = placeLoneRepos(all.map((s) => guessPlacement(s.targetProject)));
  const projects = await db.select({ id: designProjects.id, name: designProjects.name }).from(designProjects);
  return all.flatMap((s, i) => {
    if (s.projectId) return [];
    const g = guesses[i];
    const match = g.project ? projects.find((p) => p.name.toLowerCase() === g.project!.toLowerCase()) : undefined;
    return [
      {
        sessionId: s.id,
        title: s.title,
        targetProject: s.targetProject,
        project: g.project,
        projectId: match?.id ?? null,
        repos: g.repos,
        fromRepoName: !!g.fromRepoName,
      },
    ];
  });
}

/** How many sessions have no project yet. */
export async function unsortedDesignSessionCount() {
  const db = await getDb();
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(designSessions)
    .where(isNull(designSessions.projectId));
  return row?.n ?? 0;
}
