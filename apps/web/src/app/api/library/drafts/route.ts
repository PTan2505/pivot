import { listDrafts, prepareDraft } from "@pivot/core/library-drafts";
import { body, json, route } from "@/lib/server/http";

/** The designs prepared for the public library, newest first (SPEC §26). */
export const GET = route(async () => json({ drafts: await listDrafts() }));

/** Prepares one of the owner's saved designs, by `id` or `name`, on this computer. Follow it at `/api/library/drafts/[id]`. */
export const POST = route(async (req: Request) => {
  const { draft } = await prepareDraft(await body(req));
  return json({ draft }, { status: 202 });
});
