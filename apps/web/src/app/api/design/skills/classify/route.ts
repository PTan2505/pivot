import { z } from "zod";
import { classifySkills, STACK_LIMITS } from "@pivot/core/skill-stack";
import { SKILL_LABELS } from "@pivot/core/types";
import { body, json, route } from "@/lib/server/http";

const input = z.object({
  items: z
    .array(
      z.object({
        name: z.string().min(1).max(STACK_LIMITS.name),
        project: z.string().max(STACK_LIMITS.project).optional(),
        label: z.enum(SKILL_LABELS),
        reason: z.string().max(STACK_LIMITS.reason).default(""),
      }),
    )
    .max(STACK_LIMITS.classify),
});

/** Labels from Claude Code (/pivot:skills): never over the owner's, and only for skills PIVOT already has. */
export const POST = route(async (req: Request) => json(await classifySkills(input.parse(await body(req)).items)));
