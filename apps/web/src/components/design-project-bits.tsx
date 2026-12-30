"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { DesignProjectDTO, DesignSessionDTO, DesignStatus } from "@pivot/core/types";
import { MockupFrame } from "@/components/mockup-frame";
import { api } from "@/lib/api";
import { ago } from "@/lib/dates";
import { cn } from "@/lib/utils";

/*
 * Pieces shared by the Design sessions page, its Sort old sessions review, the session page and the command palette.
 */

export const DESIGN_STATUS_LABEL: Record<DesignStatus, string> = {
  exploring: "Exploring",
  approved: "Approved",
  building: "Building",
  done: "Done",
  abandoned: "Abandoned",
};

export type ProjectsData = { projects: DesignProjectDTO[]; unsorted: number };

export const projectsKey = ["design-projects"] as const;

/** Every project with its folders, repos and session count, and how many sessions are Unsorted. */
export function useDesignProjects() {
  return useQuery({ queryKey: projectsKey, queryFn: () => api<ProjectsData>("/api/design/projects") });
}

/** Design sessions, the last changed first, each with its latest round and whether it waits for the owner. */
export function useDesignSessions({ query = "", enabled = true }: { query?: string; enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ["design-sessions", query || "all"],
    queryFn: () => api<{ sessions: DesignSessionDTO[] }>(`/api/design/sessions?limit=200${query ? `&${query}` : ""}`),
    enabled,
  });
}

/** A folder as the owner reads it: the home folder as ~. */
export const tilde = (p: string) => p.replace(/^\/(?:Users|home)\/[^/]+(?=\/|$)/, "~");

/** The link to a session's place in the list, where its card lights up once (`data-landed`, design-projects.tsx). */
export function placeHref(projectId: string | null, repo?: string, sessionId?: string) {
  const q = new URLSearchParams({ project: projectId ?? "unsorted" });
  if (repo) q.set("repo", repo);
  return `/design?${q}${sessionId ? `#s-${sessionId}` : ""}`;
}

/** Whose turn it is: amber while it waits for you, a check once approved or built, grey for the rest. */
export type Turn = "you" | "approved" | "done" | "quiet";

/** The mark before a session's status: a dot, or a check. */
export function TurnMark({ turn }: { turn: Turn }) {
  if (turn === "approved" || turn === "done")
    return <Check aria-hidden className={cn("size-4 shrink-0", turn === "approved" ? "text-success" : "text-ink")} />;
  return (
    <span aria-hidden className={cn("size-2 shrink-0 rounded-full", turn === "you" ? "bg-warning" : "bg-ink-subtle")} />
  );
}

/** A session's status in a list, in a few words. */
function listStatus(s: DesignSessionDTO): [Turn, string] {
  switch (s.status) {
    case "exploring":
      if (s.waiting) return ["you", `Round ${s.latest?.round ?? 1} is waiting for you`];
      return ["quiet", s.latest ? "Claude has your notes" : "No mockups yet"];
    case "approved":
      return ["approved", "Approved"];
    case "building":
      return ["quiet", "Being built"];
    case "done":
      return ["done", "Built and checked"];
    case "abandoned":
      return ["quiet", "Stopped"];
  }
}

/** One session in the list: a picture of its latest round, its name, where it is filed and when it changed, its status. */
export function SessionCard({ session: s, showProject }: { session: DesignSessionDTO; showProject: boolean }) {
  const [turn, words] = listStatus(s);
  const repos = s.repos.map((r) => r.name).filter((n) => n !== s.project?.name || !showProject);
  const filed = [showProject ? (s.project?.name ?? "Unsorted") : "", ...repos].filter(Boolean).join(", ");
  return (
    <li className="min-w-0">
      <Link
        id={`s-${s.id}`}
        href={`/design/${s.id}`}
        className="session-card group block scroll-mt-28 rounded-2xl outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-text focus-visible:outline-solid"
      >
        <span className="picture pic-edge relative block aspect-[8/5] w-full rounded-2xl transition-[filter] duration-(--t-fast) group-hover:brightness-108">
          {s.latest ? (
            <MockupFrame id={s.latest.coverId} title="" width={1440} still className="size-full" />
          ) : (
            <span className="edge-light grid size-full place-items-center rounded-2xl plate text-[13px] text-ink-muted">
              No mockups yet
            </span>
          )}
        </span>
        <span className="mt-2.5 block truncate text-[15px] leading-6 font-medium text-ink group-hover:underline group-hover:underline-offset-3">
          {s.title}
        </span>
        <span className="block truncate text-[13px] leading-5 text-ink-muted">
          {[filed, ago(s.updatedAt)].filter(Boolean).join(", ")}
        </span>
        <span className="mt-1.5 flex items-center gap-2 text-[14px] leading-6 text-ink">
          <TurnMark turn={turn} />
          {words}
        </span>
      </Link>
    </li>
  );
}
