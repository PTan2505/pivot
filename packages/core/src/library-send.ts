// Sends a prepared draft to the owner's public library (docs/hosted-library-requirements.md §7). PIVOT only sends: the
// site has no way to reach it (A6), and the key it holds opens drafts and nothing else.
//
// What leaves is a list of named fields, never "everything except" (S2): a report's warnings can hold private names and a
// saved design holds folders and session ids, so none of those is passed on.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { dataDir } from "./config";
import { draftPart, getDraft } from "./library-drafts";
import { areaNames, fieldGaps, LibraryError } from "./library-fields";

export interface LibrarySite {
  /** https://… , or null when no library is set. */
  url: string | null;
  ready: boolean;
}
export interface LibraryStanding {
  published: { version: number; at: number; seal: string } | null;
  draft: { id: string; at: number; seal: string } | null;
  withdrawn: boolean;
  url: string | null;
}

const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];

/** LIBRARY_URL and LIBRARY_UPLOAD_KEY, from PIVOT's own .env. A scratch PIVOT only reaches a site on this computer (U4). */
function config(env: NodeJS.ProcessEnv = process.env) {
  const raw = env.LIBRARY_URL?.trim();
  const key = env.LIBRARY_UPLOAD_KEY?.trim();
  if (!raw || !key) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new LibraryError("LIBRARY_URL isn't an address.");
  }
  const here = LOOPBACK.includes(url.hostname);
  if (url.protocol !== "https:" && !(here && url.protocol === "http:"))
    throw new LibraryError("LIBRARY_URL has to start with https://.");
  if (!here && existsSync(path.join(dataDir(), "pivot-scratch.json")))
    throw new LibraryError("A scratch PIVOT only sends to a library on this computer.");
  return { url: url.origin, key };
}

export function librarySite(): LibrarySite {
  const c = config();
  return { url: c?.url ?? null, ready: !!c };
}

/** Which design it is, for the site: the same every time, and it says nothing else. */
export const sourceOf = (designId: string) => createHash("sha256").update(`pivot-library:${designId}`).digest("hex");

async function ask(pathname: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  const c = config();
  if (!c) throw new LibraryError("No library is set. Put LIBRARY_URL and LIBRARY_UPLOAD_KEY in PIVOT's .env.");
  let res: Response;
  try {
    res = await fetch(`${c.url}${pathname}`, {
      ...init,
      headers: { ...init.headers, authorization: `Bearer ${c.key}` },
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new LibraryError("The library didn't answer. The draft is kept here.");
  }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok)
    throw new LibraryError(typeof body.error === "string" ? body.error : `The library answered ${res.status}.`);
  return body;
}

export const libraryStanding = async (designId: string) =>
  (await ask(`/api/drafts/${sourceOf(designId)}`)) as unknown as LibraryStanding;

export async function sendDraft(id: string): Promise<{ id: string; url: string }> {
  const d = await getDraft(id);
  if (!d) throw new LibraryError("This draft isn't here any more. Prepare the design again.");
  if (d.status !== "ready" || !d.manifest) throw new LibraryError("Only a finished draft can be sent.");
  const gaps = fieldGaps(d.fields, d.prompt, "said");
  if (gaps.length) throw new LibraryError(`Still to fill in: ${gaps.join(", ")}.`);
  // people may only use what comes with its terms; a site on this computer is for trying things out
  const to = librarySite().url;
  if (to && !LOOPBACK.includes(new URL(to).hostname) && !d.manifest.files.some((f) => f.path === "LICENSE.md"))
    throw new LibraryError("The library's licence isn't inside. Write it, then prepare the design again.");
  const { name, description, kind, type, colour, styles } = d.fields;
  const r = d.report;
  const draft = {
    source: sourceOf(d.designId),
    slug: d.name,
    fields: { name, description, kind, type, colour, styles },
    prompt: d.prompt,
    kit: r.kit ? { source: sourceOf(r.kit.id), name: r.kit.name } : null,
    report: {
      steps: r.steps.map((s) => ({ step: s.step, note: s.note, ms: s.ms })),
      check: r.check ? { errors: r.check.errors, warnings: r.check.warnings, open: r.check.open } : null,
      areas: areaNames(r.areas?.desktop ?? []),
      swatches: r.swatches ?? [],
      madeWith: r.madeWith ?? [],
    },
    manifest: d.manifest,
  };
  const form = new FormData();
  form.set("draft", JSON.stringify(draft));
  for (const p of d.manifest.parts) {
    // read again from the store, and checked against its sha256: what was tried is what is sent
    const part = await draftPart(id, p.name);
    if (!part) throw new LibraryError(`${p.name} is missing here. Prepare the design again.`);
    form.set(p.name, new Blob([new Uint8Array(part.data)], { type: p.type }), p.name);
  }
  const res = await ask("/api/drafts", { method: "POST", body: form });
  return { id: String(res.id), url: String(res.url) };
}
