import { sendDraft } from "@pivot/core/library-send";
import { json, route, type IdParams } from "@/lib/server/http";

/** Sends a finished draft to the owner's library, where it waits for the owner. It publishes nothing. */
export const POST = route(async (_req: Request, { params }: IdParams) =>
  json({ sent: await sendDraft((await params).id) }),
);
