import { lastSyncedAt, listDesignSkills } from "@pivot/core/skill-stack";
import { json, route } from "@/lib/server/http";

/** The skills the design workflow knows, each with its label, and when they were last synced (`?project=` narrows). */
export const GET = route(async (req: Request) => {
  const project = new URL(req.url).searchParams.get("project") ?? undefined;
  return json({ skills: await listDesignSkills({ project }), syncedAt: await lastSyncedAt() });
});
