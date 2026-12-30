import { getLibrarySettings, saveLibrarySettings } from "@pivot/core/library-drafts";
import { body, json, route } from "@/lib/server/http";

/** The library's licence text and the owner's list of private names, both kept in PIVOT's database only. */
export const GET = route(async () => json(await getLibrarySettings()));
export const PATCH = route(async (req: Request) => json(await saveLibrarySettings(await body(req))));
