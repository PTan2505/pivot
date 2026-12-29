import { AddAmbiguousError, findToAdd } from "@pivot/core/add-code";
import { HttpError, json, route } from "@/lib/server/http";

/** What `pivot-studio add <name>` writes: a saved design or component by `?name=` (its id, title or command-line name). */
export const GET = route(async (req: Request) => {
  const name = new URL(req.url).searchParams.get("name") ?? "";
  try {
    const item = await findToAdd(name);
    if (!item) throw new HttpError(404, `PIVOT has no saved design or component called "${name.slice(0, 80)}".`);
    return json(item);
  } catch (err) {
    if (err instanceof AddAmbiguousError) return json({ error: err.message, matches: err.matches }, { status: 409 });
    throw err;
  }
});
