import { z } from "zod";
import { DesignProjectError, mergeDesignProject, renameDesignProject } from "@pivot/core/design-projects";
import { body, HttpError, json, route, type IdParams } from "@/lib/server/http";

const input = z.union([
  z.object({ name: z.string().max(200) }).strict(),
  z.object({ mergeInto: z.string().max(100) }).strict(),
]);

/** Renames a project (`{ name }`), or merges it into another (`{ mergeInto }`): its sessions and folders move there. */
export const PATCH = route(async (req: Request, { params }: IdParams) => {
  const { id } = await params;
  const change = input.parse(await body(req));
  try {
    return json(
      "name" in change ? await renameDesignProject(id, change.name) : await mergeDesignProject(id, change.mergeInto),
    );
  } catch (err) {
    if (err instanceof DesignProjectError)
      throw new HttpError(/^No design project/.test(err.message) ? 404 : 400, err.message);
    throw err;
  }
});
