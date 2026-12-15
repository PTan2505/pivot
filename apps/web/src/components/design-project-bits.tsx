"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { DesignProjectDTO, DesignRepo, DesignSessionDTO, DesignStatus } from "@pivot/core/types";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

/*
 * Pieces shared by the Design sessions page (grouped by project › repo, direction "Project rail", design session
 * e927153c approved 2026-12-11), its Sort old sessions review and the session page's Move to….
 */

export const DESIGN_STATUS_LABEL: Record<DesignStatus, string> = {
  exploring: "Exploring",
  approved: "Approved",
  building: "Building",
  done: "Done",
  abandoned: "Abandoned",
};

/** Page actions are inverse: the top bar's Add is the screen's one ember button (One Ember Rule). */
export const INVERSE = "rounded-full bg-inverse text-on-inverse hover:bg-inverse/90 hover:text-on-inverse";

/** Checkboxes in these screens fill with ink, not ember. */
export const INK_CHECK =
  "size-[18px] rounded-[6px] border-ink-subtle data-checked:border-inverse data-checked:bg-inverse data-checked:text-on-inverse dark:data-checked:bg-inverse";

export type ProjectsData = { projects: DesignProjectDTO[]; unsorted: number };

export const projectsKey = ["design-projects"] as const;

/** Every project with its folders, repos and session count, and how many sessions are Unsorted. */
export function useDesignProjects() {
  return useQuery({ queryKey: projectsKey, queryFn: () => api<ProjectsData>("/api/design/projects") });
}

/** A folder as the owner reads it: the home folder as ~. */
export const tilde = (p: string) => p.replace(/^\/(?:Users|home)\/[^/]+(?=\/|$)/, "~");

/** The link to a session's place in the list, where its row lights up once (`data-landed`, design-projects.tsx). */
export function placeHref(projectId: string | null, repo?: string, sessionId?: string) {
  const q = new URLSearchParams({ project: projectId ?? "unsorted" });
  if (repo) q.set("repo", repo);
  return `/design?${q}${sessionId ? `#s-${sessionId}` : ""}`;
}

const shortDate = (at: string) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/**
 * One session in a list: the title, "also in …" for its other repos, the status chip, then what it designs and when.
 * `anchor` gives it the `s-<id>` id that a link to its place targets (only its first appearance on a page).
 */
export function SessionRow({
  session: s,
  also,
  meta,
  anchor,
}: {
  session: DesignSessionDTO;
  /** Its other repos, shown as "also in …". */
  also?: string[];
  /** The second line, when it isn't the surface and date. */
  meta?: string;
  anchor?: boolean;
}) {
  return (
    <li className="min-w-0">
      <Link
        id={anchor ? `s-${s.id}` : undefined}
        href={`/design/${s.id}`}
        className="session-row relative flex scroll-mt-28 flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] bg-surface px-4 py-3 transition-colors duration-150 ease-out outline-none hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid"
      >
        <span className="line-clamp-2 min-w-0 flex-1 text-[15px] [overflow-wrap:anywhere] text-ink sm:line-clamp-1">
          {s.title}
        </span>
        {also && also.length > 0 && (
          <span className="text-xs whitespace-nowrap text-ink-muted">also in {also.join(", ")}</span>
        )}
        <span className="rounded-full bg-surface-raised px-2.5 py-0.5 text-xs text-ink-secondary">
          {DESIGN_STATUS_LABEL[s.status]}
        </span>
        <span className="basis-full truncate text-xs text-ink-muted">
          {meta ?? [s.surface, `updated ${shortDate(s.updatedAt)}`].filter(Boolean).join(" · ")}
        </span>
      </Link>
    </li>
  );
}

/** A session's repos by name, in its own order. */
export const repoNames = (repos: DesignRepo[]) => repos.map((r) => r.name);

/** The count beside a rail entry or a pill, in mono. */
export function Count({ n, className }: { n: number; className?: string }) {
  return <span className={cn("font-mono text-[12px] text-ink-subtle tabular-nums", className)}>{n}</span>;
}
