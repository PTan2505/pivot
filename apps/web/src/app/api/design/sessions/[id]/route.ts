import { z } from "zod";
import { isValidApiToken } from "@pivot/core/api-token";
import { DesignError, getDesignSession, setDesignSessionStatus, watchDesignSession } from "@pivot/core/design";
import { DesignProjectError, placeDesignSession } from "@pivot/core/design-projects";
import { cleanRepos } from "@pivot/core/design-repos";
import { DESIGN_STATUSES } from "@pivot/core/types";
import { body, HttpError, json, route, type IdParams } from "@/lib/server/http";

export const GET = route(async (_req: Request, { params }: IdParams) => {
  const { id } = await params;
  const s = await watchDesignSession(id); // polled for as long as the session is open
  if (!s) throw new HttpError(404, "Design session not found.");
  return json(s);
});

const patch = z
  .object({
    status: z.enum(DESIGN_STATUSES).optional(),
    /** The project to file it in; null: Unsorted. */
    projectId: z.string().max(100).nullable().optional(),
    /** Its repos, replacing the list (with projectId). */
    repos: z
      .array(
        z.object({
          key: z.string().max(300).optional(),
          name: z.string().max(100).optional(),
          remote: z.string().max(300).optional(),
        }),
      )
      .max(12)
      .optional(),
  })
  .refine((x) => x.status !== undefined || x.projectId !== undefined, "Send a status, or a projectId to file it.")
  .refine((x) => x.repos === undefined || x.projectId !== undefined, "repos go with a projectId.");

/**
 * Changes a session's status (building, done, abandoned…), or files it in a project (and its repos). "approved" needs a
 * recorded approval (409 otherwise). An agent (a request with the API token) marks a session done only after recording
 * its QA; the owner's own click in PIVOT doesn't need one.
 */
export const PATCH = route(async (req: Request, { params }: IdParams) => {
  const { id } = await params;
  const { status, projectId, repos } = patch.parse(await body(req));
  if (!(await getDesignSession(id))) throw new HttpError(404, "Design session not found.");
  if (projectId !== undefined) {
    try {
      await placeDesignSession(id, { projectId, repos: repos ? cleanRepos(repos) : undefined });
    } catch (err) {
      if (err instanceof DesignProjectError) throw new HttpError(404, err.message);
      if (err instanceof Error && /At most/.test(err.message)) throw new HttpError(400, err.message);
      throw err;
    }
  }
  if (status) {
    const agent = isValidApiToken(req.headers.get("authorization")?.replace(/^Bearer\s+/i, ""));
    try {
      await setDesignSessionStatus(id, status, { requireQa: agent });
    } catch (err) {
      if (err instanceof DesignError) throw new HttpError(409, err.message);
      throw err;
    }
  }
  return json(await getDesignSession(id));
});
