import { listDesignSessions } from "@pivot/core/design";
import { json, route } from "@/lib/server/http";

/**
 * Design sessions, most recently changed first. `?project=` narrows to one old free-text target project,
 * `?projectId=` to one project, `?unsorted=1` to the sessions with none, and `?repo=` to those for a repo of that name.
 */
export const GET = route(async (req: Request) => {
  const sp = new URL(req.url).searchParams;
  return json({
    sessions: await listDesignSessions({
      targetProject: sp.get("project") ?? undefined,
      projectId: sp.get("projectId") ?? undefined,
      unsorted: sp.get("unsorted") === "1",
      repo: sp.get("repo") ?? undefined,
      limit: Math.min(200, Number(sp.get("limit")) || 50),
    }),
  });
});
