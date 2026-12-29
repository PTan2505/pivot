import { withoutServerOwnedMeta } from "@pivot/core/skills";
import { withKit } from "@pivot/core/my-designs";
import { getResource, trashResources, updateResource } from "@pivot/core/resources";
import { body, HttpError, json, route, type IdParams } from "@/lib/server/http";

export const GET = route(async (_req: Request, { params }: IdParams) => {
  const r = await getResource((await params).id);
  if (!r) throw new HttpError(404, "Resource not found.");
  return json(await withKit(r));
});

export const PATCH = route(async (req: Request, { params }: IdParams) => {
  const r = await updateResource((await params).id, withoutServerOwnedMeta(await body(req)));
  if (!r) throw new HttpError(404, "Resource not found.");
  return json(await withKit(r));
});

/** Moves to trash; permanent deletion goes through /api/resources/bulk. */
export const DELETE = route(async (_req: Request, { params }: IdParams) => {
  await trashResources([(await params).id]);
  return json({ ok: true });
});
