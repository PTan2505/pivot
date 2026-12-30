import { deleteDraft, getDraft, updateDraft } from "@pivot/core/library-drafts";
import { body, HttpError, json, route, type IdParams } from "@/lib/server/http";

const found = <T>(draft: T | null) => {
  if (!draft) throw new HttpError(404, "There is no draft with that id.");
  return json({ draft });
};

export const GET = route(async (_req: Request, { params }: IdParams) => found(await getDraft((await params).id)));

/** The owner's corrections to the card and the prompt. */
export const PATCH = route(async (req: Request, { params }: IdParams) =>
  found(await updateDraft((await params).id, await body(req))),
);

export const DELETE = route(async (_req: Request, { params }: IdParams) => {
  if (!(await deleteDraft((await params).id))) throw new HttpError(404, "There is no draft with that id.");
  return json({ ok: true });
});
