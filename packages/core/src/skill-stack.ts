// The skill stack (docs/skill-stack-plan.md): which installed skill fills each specialist role of the design
// workflow. Skills are synced from disk (global and plugin) or reported by /pivot:skills (a project's own), each gets
// one label (PIVOT's rules, Claude Code once, or the owner), and a stack picks at most one skill per role at three
// levels: the session, the project and the default. Nothing here reads or writes a skill's own files beyond SKILL.md's
// name, description and hash.
import { and, desc, eq, inArray, max, ne, sql } from "drizzle-orm";
import { getDb } from "./db/client";
import { appSettings, designSessions, designSkills, designStacks } from "./db/schema";
import { ruleLabel, skillFrontmatter } from "./skill-labels";
import { scanDiskSkills } from "./skills";
import {
  BUILT_IN_STACK,
  SKILL_LABELS,
  STACK_ROLES,
  type DesignSkillDTO,
  type DesignStackDTO,
  type ResolvedRoleDTO,
  type ResolvedStackDTO,
  type SessionStackDTO,
  type SkillLabel,
  type SkillOrigin,
  type StackLevel,
  type StackRole,
  type StackRoles,
} from "./types";

export class SkillStackError extends Error {}

const SYNC_KEY = "designSkillsSync";

export const STACK_LIMITS = {
  name: 120,
  description: 2000,
  path: 1000,
  reason: 200,
  project: 200,
  projectSkills: 300,
  classify: 300,
  userWords: 2000,
} as const;

/** A skill name as Claude Code shows it: `animate`, `figma:figma-use`. */
const SKILL_NAME = /^[a-z0-9][a-z0-9._:-]{0,119}$/i;
const isRole = (x: unknown): x is StackRole => (STACK_ROLES as readonly unknown[]).includes(x);
const isLabel = (x: unknown): x is SkillLabel => (SKILL_LABELS as readonly unknown[]).includes(x);

type SkillRow = typeof designSkills.$inferSelect;

function toDto(r: SkillRow): DesignSkillDTO {
  return {
    id: r.id,
    name: r.name,
    origin: r.origin as SkillOrigin,
    project: r.project,
    description: r.description,
    path: r.path,
    label: isLabel(r.label) ? r.label : "unclassified",
    labelSource: r.labelSource as DesignSkillDTO["labelSource"],
    labelReason: r.labelReason,
    stale: r.labelSource === "claude" && r.labelledHash !== r.hash,
    missing: r.missing,
    updatedAt: r.updatedAt.toISOString(),
  };
}

/** A skill /pivot:skills should label: unknown to the rules, or labelled by Claude Code for an older SKILL.md. */
const needsLabel = (s: DesignSkillDTO) => !s.missing && (s.label === "unclassified" || s.stale);

/** Keeps the roles of a stored or sent stack that are valid: a role name mapped to a skill name or "none". */
export function cleanRoles(input: unknown): StackRoles {
  const v = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out: StackRoles = {};
  for (const role of STACK_ROLES) {
    const x = v[role];
    if (typeof x === "string" && (x === "none" || SKILL_NAME.test(x))) out[role] = x;
  }
  return out;
}

// ---- Sync ----------------------------------------------------------------------------------------------------------

export interface SkillOnDisk {
  name: string;
  description: string;
  path: string;
  hash: string;
}

export interface SyncReport {
  added: number;
  updated: number;
  missing: number;
  /** Skills that need a label from /pivot:skills (or the owner). */
  needsLabel: DesignSkillDTO[];
  syncedAt: string;
}

/**
 * Writes one origin's skills as found now: new ones get the rules' label (or unclassified), a changed SKILL.md updates
 * the description and hash (a rule's label is checked again; Claude Code's becomes stale; the owner's stays), and the
 * ones no longer there are marked missing, never deleted.
 */
async function upsertOrigin(origin: SkillOrigin, project: string, found: SkillOnDisk[]) {
  const db = await getDb();
  const existing = await db
    .select()
    .from(designSkills)
    .where(and(eq(designSkills.origin, origin), eq(designSkills.project, project)));
  const byName = new Map(existing.map((r) => [r.name, r]));
  let added = 0;
  let updated = 0;
  const seen = new Set<string>();
  for (const s of found) {
    if (!SKILL_NAME.test(s.name) || seen.has(s.name)) continue;
    seen.add(s.name);
    const fields = {
      description: s.description.slice(0, STACK_LIMITS.description),
      path: s.path.slice(0, STACK_LIMITS.path),
      hash: s.hash.slice(0, 128),
    };
    const rule = ruleLabel(s.name);
    const row = byName.get(s.name);
    if (!row) {
      await db
        .insert(designSkills)
        .values({
          name: s.name,
          origin,
          project,
          ...fields,
          label: rule?.label ?? "unclassified",
          labelSource: "rule",
          labelReason: rule?.reason ?? "",
          labelledHash: fields.hash,
        })
        .onConflictDoNothing();
      added++;
      continue;
    }
    const changed =
      row.missing ||
      row.hash !== fields.hash ||
      row.description !== fields.description ||
      row.path !== fields.path ||
      (row.labelSource === "rule" && row.label !== (rule?.label ?? "unclassified"));
    if (!changed) continue;
    const relabel =
      row.labelSource === "rule"
        ? { label: rule?.label ?? "unclassified", labelReason: rule?.reason ?? "", labelledHash: fields.hash }
        : {};
    await db
      .update(designSkills)
      .set({ ...fields, ...relabel, missing: false, updatedAt: new Date() })
      .where(eq(designSkills.id, row.id));
    updated++;
  }
  const gone = existing.filter((r) => !seen.has(r.name) && !r.missing).map((r) => r.id);
  if (gone.length)
    await db.update(designSkills).set({ missing: true, updatedAt: new Date() }).where(inArray(designSkills.id, gone));
  return { added, updated, missing: gone.length };
}

/** A project's skills as /pivot:skills reads them from `<project>/.claude/skills`. */
export interface ProjectSkillsInput {
  project: string;
  skills: { name: string; description?: string; path?: string; hash: string }[];
}

/**
 * Syncs the global and plugin skills from disk and, when given, one project's skills as /pivot:skills reported them.
 * Returns what changed and the skills that still need a label.
 */
export async function syncDesignSkills(input: { projectSkills?: ProjectSkillsInput } = {}): Promise<SyncReport> {
  const disk = await scanDiskSkills();
  const pick = (origin: "global" | "plugin") =>
    disk
      .filter((d) => d.origin === origin)
      .map((d) => ({
        name: d.skillName,
        description: skillFrontmatter(d.content).description ?? "",
        path: d.realPath,
        hash: d.hash,
      }));
  const totals = { added: 0, updated: 0, missing: 0 };
  const add = (r: typeof totals) => {
    totals.added += r.added;
    totals.updated += r.updated;
    totals.missing += r.missing;
  };
  add(await upsertOrigin("global", "", pick("global")));
  add(await upsertOrigin("plugin", "", pick("plugin")));
  const ps = input.projectSkills;
  if (ps) {
    const project = ps.project.trim();
    if (!project || project.length > STACK_LIMITS.project) throw new SkillStackError("Name the project (1–200 chars).");
    if (ps.skills.length > STACK_LIMITS.projectSkills)
      throw new SkillStackError(`At most ${STACK_LIMITS.projectSkills} project skills.`);
    add(
      await upsertOrigin(
        "project",
        project,
        ps.skills.map((s) => ({ name: s.name, description: s.description ?? "", path: s.path ?? "", hash: s.hash })),
      ),
    );
  }
  await markSynced();
  const all = await listDesignSkills({ project: ps?.project.trim() });
  return { ...totals, needsLabel: all.filter(needsLabel), syncedAt: (await lastSyncedAt())! };
}

/** When the skills were last synced, kept in app_settings. */
async function markSynced() {
  const db = await getDb();
  const value = { at: new Date().toISOString() };
  await db
    .insert(appSettings)
    .values({ key: SYNC_KEY, value })
    .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: new Date() } });
}

export async function lastSyncedAt(): Promise<string | null> {
  const db = await getDb();
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, SYNC_KEY));
  return typeof row?.value.at === "string" ? row.value.at : null;
}

/** Every known skill (global, plugin, and every project's or one project's), labelled ones by role first. */
export async function listDesignSkills({ project }: { project?: string } = {}): Promise<DesignSkillDTO[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(designSkills)
    .where(
      project === undefined
        ? undefined
        : sql`${designSkills.origin} <> 'project' or ${designSkills.project} = ${project}`,
    );
  const order = (l: string) => (SKILL_LABELS as readonly string[]).indexOf(l);
  return rows
    .map(toDto)
    .sort(
      (a, b) => order(a.label) - order(b.label) || a.name.localeCompare(b.name) || a.project.localeCompare(b.project),
    );
}

// ---- Labels --------------------------------------------------------------------------------------------------------

export interface ClassifyItem {
  name: string;
  /** For a project skill: its project. */
  project?: string;
  label: SkillLabel;
  reason: string;
}

/**
 * Labels from Claude Code (/pivot:skills). Only skills PIVOT already has, only the fixed labels (never
 * "unclassified"), and never over a label the owner chose. A label is kept until that skill's SKILL.md changes.
 */
export async function classifySkills(items: ClassifyItem[]) {
  if (items.length > STACK_LIMITS.classify)
    throw new SkillStackError(`At most ${STACK_LIMITS.classify} skills at once.`);
  const db = await getDb();
  const labelled: { name: string; project: string; label: SkillLabel }[] = [];
  const skipped: { name: string; why: string }[] = [];
  for (const it of items) {
    if (!isLabel(it.label) || it.label === "unclassified") {
      skipped.push({ name: it.name, why: `"${it.label}" isn't a label you can give` });
      continue;
    }
    const project = it.project?.trim() ?? "";
    const rows = await db
      .select()
      .from(designSkills)
      .where(
        and(eq(designSkills.name, it.name), project ? eq(designSkills.project, project) : eq(designSkills.project, "")),
      );
    if (!rows.length) {
      skipped.push({ name: it.name, why: "PIVOT doesn't know this skill: run sync_skills first" });
      continue;
    }
    for (const row of rows) {
      if (row.labelSource === "owner") {
        skipped.push({ name: it.name, why: "the owner chose its label in PIVOT" });
        continue;
      }
      await db
        .update(designSkills)
        .set({
          label: it.label,
          labelSource: "claude",
          labelReason: it.reason.trim().slice(0, STACK_LIMITS.reason),
          labelledHash: row.hash,
          updatedAt: new Date(),
        })
        .where(eq(designSkills.id, row.id));
      labelled.push({ name: row.name, project: row.project, label: it.label });
    }
  }
  return { labelled, skipped };
}

/**
 * The owner's label for one skill, from PIVOT's page. "auto" hands it back to the rules (unclassified when they don't
 * know it, so /pivot:skills offers it again).
 */
export async function setSkillLabel(id: string, label: SkillLabel | "auto"): Promise<DesignSkillDTO> {
  const db = await getDb();
  const [row] = await db.select().from(designSkills).where(eq(designSkills.id, id));
  if (!row) throw new SkillStackError("No such skill.");
  const rule = ruleLabel(row.name);
  const set =
    label === "auto"
      ? { label: rule?.label ?? "unclassified", labelSource: "rule", labelReason: rule?.reason ?? "" }
      : isLabel(label) && label !== "unclassified"
        ? { label, labelSource: "owner", labelReason: "" }
        : null;
  if (!set) throw new SkillStackError(`"${label}" isn't a label.`);
  const [next] = await db
    .update(designSkills)
    .set({ ...set, labelledHash: row.hash, updatedAt: new Date() })
    .where(eq(designSkills.id, id))
    .returning();
  return toDto(next);
}

// ---- Stacks --------------------------------------------------------------------------------------------------------

/**
 * Refuses a role whose skill PIVOT hasn't labelled for that role (or doesn't know). A project's own skills count for
 * that project only. "none" is always allowed.
 */
async function checkRoles(roles: StackRoles, project: string) {
  const named = STACK_ROLES.filter((r) => roles[r] && roles[r] !== "none");
  if (!named.length) return;
  const db = await getDb();
  const rows = await db
    .select()
    .from(designSkills)
    .where(
      inArray(
        designSkills.name,
        named.map((r) => roles[r]!),
      ),
    );
  for (const role of named) {
    const name = roles[role]!;
    const fits = rows.some(
      (r) => r.name === name && r.label === role && (r.origin !== "project" || (project && r.project === project)),
    );
    if (!fits)
      throw new SkillStackError(
        `${name} isn't labelled for the ${role} role in PIVOT. Sync the skills and label it (/pivot:skills, or Settings › Design stack), or pick a skill labelled ${role}.`,
      );
  }
}

export async function getStacks(): Promise<{
  default: DesignStackDTO;
  projects: DesignStackDTO[];
  knownProjects: string[];
}> {
  const db = await getDb();
  const rows = await db.select().from(designStacks);
  const dto = (r: (typeof rows)[number]): DesignStackDTO => ({
    scope: r.scope as DesignStackDTO["scope"],
    key: r.key,
    roles: cleanRoles(r.roles),
    updatedAt: r.updatedAt.toISOString(),
  });
  const def = rows.find((r) => r.scope === "default" && r.key === "");
  const projects = rows
    .filter((r) => r.scope === "project")
    .map(dto)
    .sort((a, b) => a.key.localeCompare(b.key));
  // projects the owner designs for: from sessions and from project skills, most recent first
  const fromSessions = await db
    .select({ p: designSessions.targetProject, at: max(designSessions.updatedAt) })
    .from(designSessions)
    .where(ne(designSessions.targetProject, ""))
    .groupBy(designSessions.targetProject)
    .orderBy(desc(max(designSessions.updatedAt)));
  const fromSkills = await db
    .selectDistinct({ p: designSkills.project })
    .from(designSkills)
    .where(eq(designSkills.origin, "project"));
  const knownProjects = [
    ...new Set([...fromSessions.map((r) => r.p), ...fromSkills.map((r) => r.p), ...projects.map((p) => p.key)]),
  ];
  return {
    default: def ? dto(def) : { scope: "default", key: "", roles: {}, updatedAt: null },
    projects,
    knownProjects,
  };
}

/**
 * Sets the default stack (scope default) or a project's override (scope project, key = project name). Roles left out
 * fall through to the level below; an empty project override is removed.
 */
export async function setStack(input: {
  scope: "default" | "project";
  key?: string;
  roles: unknown;
}): Promise<DesignStackDTO> {
  if (input.scope !== "default" && input.scope !== "project") throw new SkillStackError("scope is default or project.");
  const key = input.scope === "default" ? "" : (input.key ?? "").trim();
  if (input.scope === "project" && (!key || key.length > STACK_LIMITS.project))
    throw new SkillStackError("Name the project (1–200 chars).");
  const roles = cleanRoles(input.roles);
  await checkRoles(roles, key);
  const db = await getDb();
  if (input.scope === "project" && Object.keys(roles).length === 0) {
    await db.delete(designStacks).where(and(eq(designStacks.scope, "project"), eq(designStacks.key, key)));
    return { scope: "project", key, roles: {}, updatedAt: null };
  }
  const [row] = await db
    .insert(designStacks)
    .values({ scope: input.scope, key, roles })
    .onConflictDoUpdate({ target: [designStacks.scope, designStacks.key], set: { roles, updatedAt: new Date() } })
    .returning();
  return { scope: input.scope, key, roles: cleanRoles(row.roles), updatedAt: row.updatedAt.toISOString() };
}

/** Records the stack the user chose for a session at the options checkpoint, with their words. */
export async function setSessionStack(
  sessionId: string,
  input: { roles: unknown; userWords: string },
): Promise<SessionStackDTO> {
  const db = await getDb();
  const [s] = await db.select().from(designSessions).where(eq(designSessions.id, sessionId));
  if (!s) throw new SkillStackError(`No design session ${sessionId}.`);
  const words = input.userWords.trim();
  if (!words || words.length > STACK_LIMITS.userWords)
    throw new SkillStackError("Quote the user's answer (1–2000 chars).");
  const roles = cleanRoles(input.roles);
  await checkRoles(roles, s.targetProject);
  const stack: SessionStackDTO = { roles, userWords: words, at: new Date().toISOString() };
  await db.update(designSessions).set({ stack }).where(eq(designSessions.id, sessionId));
  return stack;
}

/**
 * The skill that fills each role for a project (and a session, when given): session, then project, then default, then
 * the built-in skill of specialists.md. A skill is found among the project's own skills first, then global and plugin
 * ones; `installed` is false when PIVOT doesn't know it or it was missing at the last sync.
 */
export async function resolveStack(
  input: { targetProject?: string; sessionId?: string } = {},
): Promise<ResolvedStackDTO> {
  const db = await getDb();
  let project = input.targetProject?.trim() ?? "";
  let session: StackRoles = {};
  if (input.sessionId) {
    const [s] = await db.select().from(designSessions).where(eq(designSessions.id, input.sessionId));
    if (!s) throw new SkillStackError(`No design session ${input.sessionId}.`);
    project ||= s.targetProject;
    session = cleanRoles(s.stack?.roles);
  }
  const stacks = await getStacks();
  const projectRoles = project ? (stacks.projects.find((p) => p.key === project)?.roles ?? {}) : {};
  const levels: [StackLevel, StackRoles][] = [
    ["session", session],
    ["project", projectRoles],
    ["default", stacks.default.roles],
    ["built-in", BUILT_IN_STACK],
  ];
  const skills = await listDesignSkills({ project });
  const roles: ResolvedRoleDTO[] = STACK_ROLES.map((role) => {
    const [from, chosen] = levels.map(([l, r]) => [l, r[role]] as const).find(([, v]) => v)!;
    if (chosen === "none") return { role, skill: null, from, installed: false, origin: null, description: "" };
    const matches = skills.filter((s) => s.name === chosen);
    const found =
      matches.find((s) => s.origin === "project" && !s.missing) ?? matches.find((s) => !s.missing) ?? matches[0];
    return {
      role,
      skill: chosen!,
      from,
      installed: !!found && !found.missing,
      origin: found?.origin ?? null,
      description: found?.description ?? "",
    };
  });
  return { targetProject: project, sessionId: input.sessionId ?? null, roles, syncedAt: await lastSyncedAt() };
}

/** Rows for a backup: the owner's stacks and every skill's label. */
export async function stackBackupRows() {
  const db = await getDb();
  return {
    designStacks: await db.select().from(designStacks),
    designSkills: await db.select().from(designSkills),
  };
}

/** Restores a backup's stacks and labels without overwriting any that are here. */
export async function restoreStackRows(data: { designStacks?: unknown[]; designSkills?: unknown[] }) {
  const db = await getDb();
  for (const raw of data.designStacks ?? []) {
    const r = raw as Record<string, unknown>;
    if (r.scope !== "default" && r.scope !== "project") continue;
    await db
      .insert(designStacks)
      .values({ scope: r.scope, key: typeof r.key === "string" ? r.key : "", roles: cleanRoles(r.roles) })
      .onConflictDoNothing();
  }
  for (const raw of data.designSkills ?? []) {
    const r = raw as Record<string, unknown>;
    const str = (k: string, n: number) => (typeof r[k] === "string" ? (r[k] as string).slice(0, n) : "");
    const origin = r.origin;
    if (origin !== "global" && origin !== "plugin" && origin !== "project") continue;
    if (!SKILL_NAME.test(str("name", STACK_LIMITS.name))) continue;
    const labelSource = r.labelSource === "owner" || r.labelSource === "claude" ? r.labelSource : "rule";
    await db
      .insert(designSkills)
      .values({
        name: str("name", STACK_LIMITS.name),
        origin,
        project: str("project", STACK_LIMITS.project),
        description: str("description", STACK_LIMITS.description),
        path: str("path", STACK_LIMITS.path),
        hash: str("hash", 128),
        label: isLabel(r.label) ? r.label : "unclassified",
        labelSource,
        labelReason: str("labelReason", STACK_LIMITS.reason),
        labelledHash: str("labelledHash", 128),
        missing: true,
      })
      .onConflictDoNothing();
  }
}
