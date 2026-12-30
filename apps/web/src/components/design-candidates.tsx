"use client";

import Link from "next/link";
import { Check, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import type { DesignCandidateDTO } from "@pivot/core/types";
import { cn } from "@/lib/utils";
import { Working } from "@/components/brand";

/**
 * Gate 1 on the session page: the references Claude proposed, numbered, with previews (a library reference's cover, or
 * PIVOT's own capture of an external page), where each came from, and why it fits. The user picks by number in Claude
 * Code. Once picked, only the picked ones show, as a row; "Show all" opens the full set with the user's words.
 */
export function DesignCandidates({
  candidates,
  bare = false,
  all,
  onAll,
}: {
  candidates: DesignCandidateDTO[];
  /** Inside the session page's References part, which already names it: small pictures, then all of them on request. */
  bare?: boolean;
  /** Whether every proposed reference shows, when the page keeps it (it makes room for them). */
  all?: boolean;
  onAll?: (all: boolean) => void;
}) {
  const picked = candidates.filter((c) => c.selected);
  const [own, setOwn] = useState(false);
  const showAll = all ?? own;
  const setShowAll = onAll ?? setOwn;
  // the link Claude gives ends in #references, but the section only exists once the session has loaded
  useEffect(() => {
    if (window.location.hash === "#references") document.getElementById("references")?.scrollIntoView();
  }, []);
  const full = (!picked.length && !bare) || showAll;
  const few = picked.length ? picked : bare ? candidates.slice(0, 4) : [];
  return (
    <section
      id="references"
      aria-labelledby={bare ? undefined : "references-heading"}
      aria-label={bare ? "References" : undefined}
      className="scroll-mt-28 space-y-3"
    >
      <div className="max-w-4xl space-y-1 empty:hidden">
        {!bare && (
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h2 id="references-heading" className="text-xl font-medium tracking-[-0.02em] text-ink">
              References
            </h2>
            {picked.length > 0 && (
              <span className="text-sm text-ink-muted">
                {picked.length} picked of {candidates.length}
              </span>
            )}
          </div>
        )}
        {!picked.length && (
          <p className="text-sm text-ink-muted">
            Proposed by Claude. Tell Claude Code which numbers to use; nothing outside your library is saved to it.
          </p>
        )}
        {picked.length > 0 && showAll && picked[0].selectedWords && (
          <p className="text-sm text-ink-muted">
            You picked {picked.map((c) => c.n).join(", ")}:{" "}
            <q className="text-ink-secondary">{picked[0].selectedWords}</q>
          </p>
        )}
      </div>
      {!showAll && few.length > 0 && (
        <ul className={cn("grid gap-x-3 gap-y-3", bare ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4 lg:grid-cols-6")}>
          {few.map((c) => (
            <Mini key={c.id} c={c} />
          ))}
        </ul>
      )}
      {(showAll || few.length > 0) && (showAll || few.length < candidates.length || picked.length > 0) && (
        <button
          type="button"
          aria-expanded={showAll}
          aria-controls="references-all"
          onClick={() => setShowAll(!showAll)}
          className="min-h-6 rounded-sm text-[13px] text-link outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid [@media(pointer:coarse)]:min-h-11"
        >
          {showAll
            ? picked.length
              ? "Show picked only"
              : "Show fewer"
            : `Why these${candidates.length > few.length ? `, and all ${candidates.length} proposed` : ""}`}
        </button>
      )}
      <div id="references-all" hidden={!full} className="space-y-4">
        {GROUPS.map(({ category, label, hint }) => {
          const group = candidates.filter((c) => c.category === category);
          if (!group.length) return null;
          return (
            <div key={category} className="space-y-3">
              <h3 className="text-sm font-medium text-ink-secondary">
                {label} <span className="font-normal text-ink-muted">· {group.length}</span>
                <span className="ml-2 font-normal text-ink-muted">{hint}</span>
              </h3>
              <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {group.map((c) => (
                  <Candidate key={c.id} c={c} dimmed={picked.length > 0 && !c.selected} />
                ))}
              </ol>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** A reference as a small picture with its name, linking to it in the library or to the page. */
function Mini({ c }: { c: DesignCandidateDTO }) {
  const href = c.resourceId ? `/r/${c.resourceId}` : c.url;
  const body = (
    <>
      <span className="pic-edge block aspect-[8/5] overflow-hidden rounded-md bg-surface transition-[filter] duration-(--t-fast) group-hover:brightness-108">
        {c.previewUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- PIVOT's own image routes
          <img src={c.previewUrl} alt="" loading="lazy" className="size-full object-cover object-top" />
        )}
      </span>
      <span className="mt-1.5 block truncate text-[13px] text-ink-secondary group-hover:text-ink">{c.title}</span>
    </>
  );
  const cls =
    "group block rounded-md outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid";
  return (
    <li className="min-w-0">
      {!href ? (
        <span className={cls}>{body}</span>
      ) : c.resourceId ? (
        <Link href={href} className={cls} title={c.title}>
          {body}
        </Link>
      ) : (
        <a href={href} target="_blank" rel="noopener noreferrer" className={cls} title={c.title}>
          {body}
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      )}
    </li>
  );
}

const GROUPS = [
  { category: "layout", label: "UI layouts", hint: "Whole pages and designs" },
  { category: "component", label: "Components", hint: "Single components from catalogs or your library" },
] as const;

function Candidate({ c, dimmed }: { c: DesignCandidateDTO; dimmed: boolean }) {
  return (
    <li className="edge-light flex flex-col overflow-hidden rounded-2xl plate">
      {/* only the preview dims: the text keeps its contrast */}
      <div className={cn(dimmed && "opacity-60")}>
        <Preview c={c} />
      </div>
      <div className="flex flex-1 flex-col gap-2 px-4 py-3 text-sm">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-raised font-mono text-xs text-ink">
            {c.n}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-medium [overflow-wrap:anywhere] text-ink">{c.title}</p>
            <p className="text-xs text-ink-muted">{c.kind === "library" ? "Library" : `External · ${c.source}`}</p>
          </div>
          {c.selected && (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-raised px-2 py-0.5 text-xs text-ink">
              <Check className="size-3" aria-hidden /> Picked
            </span>
          )}
        </div>
        <p className="text-ink-secondary">{c.why}</p>
        {c.take && (
          <p className="text-xs text-ink-muted">
            <span className="text-ink-secondary">Take:</span> {c.take}
          </p>
        )}
        {c.avoid && (
          <p className="text-xs text-ink-muted">
            <span className="text-ink-secondary">Avoid:</span> {c.avoid}
          </p>
        )}
        <div className="mt-auto flex flex-wrap gap-3 pt-1 text-xs">
          {c.resourceId && (
            <Link href={`/r/${c.resourceId}`} className="text-ink underline-offset-2 hover:underline">
              Open in library
            </Link>
          )}
          {c.url && (
            <a
              href={c.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-ink underline-offset-2 hover:underline"
            >
              Original page <ExternalLink className="size-3" aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          )}
        </div>
      </div>
    </li>
  );
}

function Preview({ c }: { c: DesignCandidateDTO }) {
  if (c.previewUrl)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- PIVOT's own image routes, sized by the card
      <img
        src={c.previewUrl}
        alt={`Preview of ${c.title}`}
        loading="lazy"
        className="aspect-[16/10] w-full bg-surface-raised object-cover object-top"
      />
    );
  return (
    <div className="flex aspect-[16/10] w-full items-center justify-center bg-surface-raised px-4 text-center text-xs text-ink-muted">
      {c.previewStatus === "pending" ? (
        <span className="inline-flex items-center gap-2">
          <Working className="size-3.5" /> Capturing a preview…
        </span>
      ) : c.previewStatus === "failed" ? (
        `No preview: ${c.previewError}`
      ) : c.kind === "external" ? (
        "Not captured. Open the page to review it."
      ) : (
        "No preview"
      )}
    </div>
  );
}
