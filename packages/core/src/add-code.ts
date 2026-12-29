// What `pivot-studio add <name>` fetches: a saved design or component by its id, its title or its command-line name,
// with every file and the path it goes to (SPEC §25). Read only.
import { and, inArray, isNull } from "drizzle-orm";
import { componentSource, designSource, installCommand, slugOf, type CopySource } from "./copy-code";
import { getDb } from "./db/client";
import { resources } from "./db/schema";
import { withKit } from "./my-designs";
import { getResource } from "./resources";
import { projectFiles } from "./standalone";
import type { ComponentMeta, MyDesignMeta } from "./types";

/** Several saved items answer to that name. The API answers 409 with them, so the caller can pass an id. */
export class AddAmbiguousError extends Error {
  constructor(readonly matches: { id: string; title: string; type: string }[]) {
    super(`${matches.length} saved items have that name; pass one of their ids instead.`);
  }
}

export interface AddItem {
  id: string;
  title: string;
  name: string;
  type: "component" | "my_design";
  /** The author's own install command, when it has one (21st's). */
  installCommand?: string;
  warning?: string;
  credit?: string;
  files: { path: string; code: string }[];
  /** Fetched one by one from /api/assets/<id> and checked against the sha256. */
  assets: { path: string; assetId: string; sha256: string }[];
  packages: CopySource["packages"];
  registry: string[];
  steps: string[];
  /** With `--project`: the files that make it a project of its own. Left out when it can't run by itself. */
  project?: { path: string; code: string }[];
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function findToAdd(raw: string): Promise<AddItem | null> {
  const name = raw.trim();
  if (!name || name.length > 200) return null;
  const db = await getDb();
  const rows = await db
    .select({ id: resources.id, title: resources.title, type: resources.type })
    .from(resources)
    .where(and(inArray(resources.type, ["my_design", "component"]), isNull(resources.deletedAt)));
  const slug = slugOf(name);
  const hits = ID.test(name)
    ? rows.filter((r) => r.id === name.toLowerCase())
    : rows.filter((r) => r.title.trim().toLowerCase() === name.toLowerCase() || (!!slug && slugOf(r.title) === slug));
  if (hits.length > 1) throw new AddAmbiguousError(hits);
  const found = hits.length ? await getResource(hits[0].id) : null;
  if (!found) return null;
  const r = await withKit(found);
  const design = r.type === "my_design" ? (r.meta.myDesign as MyDesignMeta | undefined) : undefined;
  const component = r.type === "component" ? (r.meta.component as ComponentMeta | undefined) : undefined;
  const s = design ? designSource(r, design) : component ? componentSource(r, component) : null;
  if (!s) return null;
  const project = design ? projectFiles(r.title, slugOf(r.title), design) : null;
  return {
    id: r.id,
    title: r.title,
    name: slugOf(r.title) || r.id,
    type: design ? "my_design" : "component",
    ...(s.installCommand ? { installCommand: installCommand(s) } : {}),
    ...(s.warning ? { warning: s.warning } : {}),
    ...(s.credit ? { credit: s.credit } : {}),
    files: s.files.map((f) => ({ path: f.path, code: f.code })),
    assets: (design?.assets ?? []).map(({ path, assetId, sha256 }) => ({ path, assetId, sha256 })),
    packages: s.packages,
    registry: s.registry,
    steps: s.steps,
    ...(project ? { project } : {}),
  };
}
