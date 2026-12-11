import { suggestDesignPlacements } from "@pivot/core/design-projects";
import { json, route } from "@/lib/server/http";

/** Where each Unsorted session probably belongs, read from its old free text. Nothing is placed until the owner confirms. */
export const GET = route(async () => json({ suggestions: await suggestDesignPlacements() }));
