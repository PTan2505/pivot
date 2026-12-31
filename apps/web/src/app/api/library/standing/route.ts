import { librarySite, libraryStanding } from "@pivot/core/library-send";
import { json, route } from "@/lib/server/http";

/** Which library PIVOT sends to and, with `design`, what that library holds of the design. Never the key. */
export const GET = route(async (req: Request) => {
  const site = librarySite();
  const design = new URL(req.url).searchParams.get("design");
  return json({ site, standing: design && site.ready ? await libraryStanding(design) : null });
});
