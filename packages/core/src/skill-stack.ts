// A design session's skill stack (specialists.md §0): which installed skill fills each specialist role, chosen at the
// session's options checkpoint from the surface and the skills installed where the agent runs, with the user's words.
// There is no default or project stack, and PIVOT keeps no list of installed skills (removed 2026-12-15): the agent
// reads what is installed itself and checks each skill by reading its SKILL.md before naming it.
import { eq } from "drizzle-orm";
import { getDb } from "./db/client";
import { designSessions } from "./db/schema";
import { STACK_ROLES, type SessionStackDTO, type StackRole, type StackRoles } from "./types";

export class SkillStackError extends Error {}

export const STACK_LIMITS = {
  name: 120,
  job: 200,
  extra: 8,
  reason: 500,
  userWords: 2000,
} as const;

/** A skill name as Claude Code shows it: `animate`, `figma:figma-use`. */
export const SKILL_NAME = /^[a-z0-9][a-z0-9._:-]{0,119}$/i;
const isRole = (x: unknown): x is StackRole => (STACK_ROLES as readonly unknown[]).includes(x);

/** Keeps the known roles whose value is a skill name or "none"; anything else is refused. */
function cleanRoles(raw: unknown): StackRoles {
  if (!raw || typeof raw !== "object") return {};
  const out: StackRoles = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v === undefined || v === null || v === "") continue;
    if (!isRole(k)) throw new SkillStackError(`Unknown role "${k}". Roles: ${STACK_ROLES.join(", ")}.`);
    if (typeof v !== "string" || (v !== "none" && !SKILL_NAME.test(v)))
      throw new SkillStackError(`"${String(v)}" isn't a skill name for ${k}.`);
    out[k] = v;
  }
  return out;
}

function cleanExtra(raw: unknown): SessionStackDTO["extra"] {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) throw new SkillStackError("extra must be a list of { skill, job }.");
  if (raw.length > STACK_LIMITS.extra) throw new SkillStackError(`At most ${STACK_LIMITS.extra} extra skills.`);
  const out = raw.map((x) => {
    const r = (x ?? {}) as Record<string, unknown>;
    const skill = typeof r.skill === "string" ? r.skill.trim() : "";
    const job = typeof r.job === "string" ? r.job.trim() : "";
    if (!SKILL_NAME.test(skill)) throw new SkillStackError(`"${skill}" isn't a skill name.`);
    if (!job || job.length > STACK_LIMITS.job)
      throw new SkillStackError(`Say what ${skill} is for (1–${STACK_LIMITS.job} chars).`);
    return { skill, job };
  });
  return out.length ? out : undefined;
}

/** Records the stack the user chose for a session at the options checkpoint, with their words. */
export async function setSessionStack(
  sessionId: string,
  input: { roles: unknown; extra?: unknown; reason?: unknown; userWords: string },
): Promise<SessionStackDTO> {
  const db = await getDb();
  const [s] = await db.select().from(designSessions).where(eq(designSessions.id, sessionId));
  if (!s) throw new SkillStackError(`No design session ${sessionId}.`);
  const words = typeof input.userWords === "string" ? input.userWords.trim() : "";
  if (!words || words.length > STACK_LIMITS.userWords)
    throw new SkillStackError(`Quote the user's answer (1–${STACK_LIMITS.userWords} chars).`);
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (reason.length > STACK_LIMITS.reason)
    throw new SkillStackError(`Keep the reason under ${STACK_LIMITS.reason} chars.`);
  const roles = cleanRoles(input.roles);
  const extra = cleanExtra(input.extra);
  if (!Object.keys(roles).length && !extra) throw new SkillStackError("Name at least one role's skill or an extra.");
  const stack: SessionStackDTO = {
    roles,
    ...(extra ? { extra } : {}),
    ...(reason ? { reason } : {}),
    userWords: words,
    at: new Date().toISOString(),
  };
  await db.update(designSessions).set({ stack }).where(eq(designSessions.id, sessionId));
  return stack;
}
