import { z } from "zod";
import {
  createDesignProject,
  DesignProjectError,
  findDesignProject,
  listDesignProjects,
  unsortedDesignSessionCount,
} from "@pivot/core/design-projects";
import { body, HttpError, json, route } from "@/lib/server/http";

/**
 * The projects design sessions are grouped by, with their folders and repos, and how many sessions are Unsorted.
 * `?path=` instead finds the project a folder belongs to (`{ project: null }` when none has it), without making one.
 */
export const GET = route(async (req: Request) => {
  const folder = new URL(req.url).searchParams.get("path");
  if (folder !== null) return json({ project: await findDesignProject(folder) });
  return json({ projects: await listDesignProjects(), unsorted: await unsortedDesignSessionCount() });
});

/** A project with no folder, to file old sessions in. */
export const POST = route(async (req: Request) => {
  const { name } = z.object({ name: z.string().max(200) }).parse(await body(req));
  try {
    return json(await createDesignProject(name), { status: 201 });
  } catch (err) {
    if (err instanceof DesignProjectError) throw new HttpError(400, err.message);
    throw err;
  }
});
