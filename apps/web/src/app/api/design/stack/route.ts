import { resolveStack } from "@pivot/core/skill-stack";
import { json, route } from "@/lib/server/http";

/** The skill that fills each role for `?project=` and `?session=`: session, then project, then default, then built-in. */
export const GET = route(async (req: Request) => {
  const sp = new URL(req.url).searchParams;
  return json(
    await resolveStack({
      targetProject: sp.get("project") ?? undefined,
      sessionId: sp.get("session") ?? undefined,
    }),
  );
});
