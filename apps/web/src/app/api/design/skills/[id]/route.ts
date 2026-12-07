import { z } from "zod";
import { setSkillLabel } from "@pivot/core/skill-stack";
import { SKILL_LABELS } from "@pivot/core/types";
import { body, json, ownerPageOnly, route, type IdParams } from "@/lib/server/http";

const input = z.object({ label: z.enum([...SKILL_LABELS, "auto"]) });

/** The owner's label for one skill ("auto" gives it back to PIVOT's rules). Not with an agent's token. */
export const PATCH = route(async (req: Request, { params }: IdParams) => {
  ownerPageOnly(req, "labels skills");
  return json(await setSkillLabel((await params).id, input.parse(await body(req)).label));
});
