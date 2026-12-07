import { z } from "zod";
import { STACK_LIMITS, syncDesignSkills } from "@pivot/core/skill-stack";
import { body, json, route } from "@/lib/server/http";

const input = z.object({
  projectSkills: z
    .object({
      project: z.string().min(1).max(STACK_LIMITS.project),
      skills: z
        .array(
          z.object({
            name: z.string().min(1).max(STACK_LIMITS.name),
            description: z.string().max(STACK_LIMITS.description).optional(),
            path: z.string().max(STACK_LIMITS.path).optional(),
            hash: z.string().min(1).max(128),
          }),
        )
        .max(STACK_LIMITS.projectSkills),
    })
    .optional(),
});

/**
 * Rescans the global and plugin skills (Settings › Sync skills, or /pivot:skills), plus one project's own skills when
 * /pivot:skills reports them. Reads only names, descriptions and hashes; writes nothing to disk.
 */
export const POST = route(async (req: Request) => json(await syncDesignSkills(input.parse(await body(req)))));
