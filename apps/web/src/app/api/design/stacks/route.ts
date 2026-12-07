import { z } from "zod";
import { getStacks, setStack, STACK_LIMITS } from "@pivot/core/skill-stack";
import { body, json, ownerPageOnly, route } from "@/lib/server/http";

/** The default stack, every project's override, and the projects the owner designs for. */
export const GET = route(async () => json(await getStacks()));

const input = z.object({
  scope: z.enum(["default", "project"]),
  key: z.string().max(STACK_LIMITS.project).optional(),
  roles: z.record(z.string(), z.string().max(STACK_LIMITS.name)),
});

/** Sets the default stack or a project's override. The owner's choice: not with an agent's token. */
export const PUT = route(async (req: Request) => {
  ownerPageOnly(req, "chooses the default and project stacks");
  return json(await setStack(input.parse(await body(req))));
});
