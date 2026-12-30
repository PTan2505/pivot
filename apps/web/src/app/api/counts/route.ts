import { countSessionsWaiting } from "@pivot/core/design";
import { typeCounts } from "@pivot/core/resources";
import { json, route } from "@/lib/server/http";

/** Resources per type, Inbox, suggestions and trash, plus `sessions`: design sessions waiting for the owner. */
export const GET = route(async () => {
  const [counts, sessions] = await Promise.all([typeCounts(), countSessionsWaiting()]);
  return json({ ...counts, sessions });
});
