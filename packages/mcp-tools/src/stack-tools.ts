// A design session's skill stack (specialists.md §0): which installed skill fills each specialist role, chosen at the
// session's options checkpoint from the surface and the skills installed where the agent runs. set_design_stack
// records the user's answer; get_design_session shows it on a resume. There is no default or project stack.
import { z } from "zod";
import { STACK_ROLES, type SessionStackDTO } from "@pivot/core/types";
import { canWrite, ToolError, type PivotSource, type PivotWriter } from "./source";
import type { PivotTool } from "./tools";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SKILL_NAME = /^[a-z0-9][a-z0-9._:-]{0,119}$/i;
const text = (t: string) => ({ type: "text" as const, text: t });

function writer(source: PivotSource): PivotSource & PivotWriter {
  if (!canWrite(source)) throw new ToolError("read_only", "This PIVOT connection can only read. Nothing was saved.");
  return source;
}

/** The recorded stack as lines, for set_design_stack and get_design_session. */
export function sessionStackLines(s: SessionStackDTO): string[] {
  return [
    ...STACK_ROLES.filter((role) => s.roles[role]).map(
      (role) => `- ${role}: ${s.roles[role] === "none" ? "none (skipped)" : s.roles[role]}`,
    ),
    ...(s.extra ?? []).map((x) => `- ${x.skill}: ${x.job}`),
    ...(s.reason ? [`Why: ${s.reason}`] : []),
    `The user's answer: "${s.userWords}"`,
  ];
}

const skillName = z.string().min(1).max(120).regex(SKILL_NAME);
const roleValue = skillName
  .optional()
  .describe('The installed skill that fills this role, exactly as your skill list names it, or "none" to skip it.');

const setStackInput = {
  sessionId: z.string().regex(UUID).describe("The design session."),
  roles: z
    .object(
      Object.fromEntries(STACK_ROLES.map((r) => [r, roleValue])) as Record<
        (typeof STACK_ROLES)[number],
        typeof roleValue
      >,
    )
    .describe(
      "The roles the risk rules call for this session, each with its skill; leave out a role that doesn't run.",
    ),
  extra: z
    .array(
      z.object({
        skill: skillName.describe("An installed skill for a job the roles don't cover."),
        job: z.string().min(1).max(200).describe("What it does in this session, in a few words."),
      }),
    )
    .max(8)
    .optional()
    .describe("Skills beyond the roles, e.g. one built for scroll-driven sites, or a 3D tool."),
  reason: z
    .string()
    .max(500)
    .optional()
    .describe("Why this stack suits the surface (its kind of interface, audience, motion), in one or two lines."),
  userWords: z.string().min(1).max(2000).describe("The user's answer at the options checkpoint, word for word."),
};

const setDesignStack: PivotTool<typeof setStackInput> = {
  name: "set_design_stack",
  title: "Record a session's skill stack",
  description:
    "Records the skills the user chose for this design session at the options checkpoint: which installed skill fills each specialist role (ux, visual, motion, qa, copy), any extra skill with its job, why the stack suits the surface, and the user's words. A resumed session reads it in get_design_session instead of asking again. Record only the user's answer, after confirming each skill is installed by reading its SKILL.md.",
  inputSchema: setStackInput,
  async run(source, { sessionId, roles, extra, reason, userWords }) {
    const w = writer(source);
    if (!w.setSessionStack)
      throw new ToolError("not_supported", "This PIVOT app can't record a session's skills yet: update PIVOT.");
    const clean = Object.fromEntries(Object.entries(roles).filter(([, v]) => v));
    const s = await w.setSessionStack(sessionId, { roles: clean, extra, reason, userWords });
    return {
      content: [text(["Recorded the session's skills:", ...sessionStackLines(s)].join("\n"))],
      structuredContent: { ...s },
    };
  },
};

export const STACK_TOOLS = [setDesignStack] as PivotTool[];
