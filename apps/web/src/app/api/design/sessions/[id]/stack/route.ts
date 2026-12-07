import { z } from "zod";
import { getDesignSession } from "@pivot/core/design";
import { setSessionStack, STACK_LIMITS } from "@pivot/core/skill-stack";
import { body, HttpError, json, route, type IdParams } from "@/lib/server/http";

const input = z.object({
  roles: z.record(z.string(), z.string().max(STACK_LIMITS.name)),
  userWords: z.string().max(STACK_LIMITS.userWords),
});

/** Records the stack the user chose for this session at the options checkpoint, with their words. */
export const PUT = route(async (req: Request, { params }: IdParams) => {
  const { id } = await params;
  if (!(await getDesignSession(id))) throw new HttpError(404, "Design session not found.");
  return json(await setSessionStack(id, input.parse(await body(req))));
});
