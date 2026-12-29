import { designsUsing } from "@pivot/core/my-designs";
import { json, route, type IdParams } from "@/lib/server/http";

/** The designs built with this shared kit. */
export const GET = route(async (_req: Request, { params }: IdParams) =>
  json({ designs: await designsUsing((await params).id) }),
);
