"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { DesignProjectDTO, DesignRepo, DesignSessionDTO } from "@pivot/core/types";
import { Working } from "@/components/brand";
import { projectsKey } from "@/components/design-project-bits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

/*
 * Sort old sessions: the Unsorted pane. PIVOT's guesses (read from each session's old free text) grouped by the project
 * they suggest; the owner checks the rows, picks where the group goes (a new project, named as they like, or an existing
 * one) and places one group at a time. Nothing is placed before they press Place; each Place has an Undo.
 */

interface Suggestion {
  sessionId: string;
  title: string;
  targetProject: string;
  project: string | null;
  projectId: string | null;
  repos: DesignRepo[];
  fromRepoName: boolean;
}

interface Row extends Suggestion {
  checked: boolean;
  /** The repo picked for a session with one or none: its name, or "" for no repo. Sessions in several keep theirs. */
  repo: string;
}

interface Placed {
  projectId: string;
  projectName: string;
  /** The project was made by this Place: Undo removes it again when it is left empty. */
  created: boolean;
  sessions: { id: string; repos: DesignRepo[] }[];
  left: number;
}

interface Group {
  key: string;
  label: string;
  /** "new", or an existing project's id. */
  target: string;
  newName: string;
  rows: Row[];
  state: "open" | "saving" | "placing" | "placed";
  /** The project an earlier Place of this group made, kept so a retry doesn't make another. */
  made?: { id: string; name: string };
  placed?: Placed;
}

const NONE = "__none";

function groupsFrom(suggestions: Suggestion[]): Group[] {
  const map = new Map<string, Group>();
  for (const s of suggestions) {
    const key = s.project?.toLowerCase() ?? NONE;
    if (!map.has(key))
      map.set(key, {
        key,
        label: s.project ?? "No guess",
        target: s.projectId ?? "new",
        newName: s.project ?? "",
        rows: [],
        state: "open",
      });
    map.get(key)!.rows.push({
      ...s,
      // a guess from a repo name alone, or no guess at all, waits for the owner's tick
      checked: !s.fromRepoName && !!s.project,
      repo: s.repos.length === 1 ? s.repos[0].name : "",
    });
  }
  // the biggest groups first; sessions with no guess last
  return [...map.values()].sort(
    (a, b) => Number(a.key === NONE) - Number(b.key === NONE) || b.rows.length - a.rows.length,
  );
}

export function SortReview({ projects, unsorted }: { projects: DesignProjectDTO[]; unsorted: number }) {
  const { data, isLoading } = useQuery({
    queryKey: ["design-suggestions"],
    queryFn: () => api<{ suggestions: Suggestion[] }>("/api/design/projects/suggestions"),
    // read fresh each time the review opens, and never swapped under it while open
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <h2 className="text-[20px] leading-7 font-medium tracking-[-0.015em]">Sort old sessions</h2>
        <p className="max-w-[68ch] text-sm text-ink-muted">
          These sessions were made before projects. PIVOT guessed each one’s project and repo from the name it was saved
          under. Check them, change what’s wrong, then place each group. Nothing moves until you press Place.
        </p>
      </div>
      {isLoading || !data ? (
        <Working className="size-4" label="Loading" />
      ) : (
        // the review works on the suggestions as they were when it opened, so a placed group stays as its line
        <Review initial={groupsFrom(data.suggestions)} projects={projects} unsorted={unsorted} />
      )}
    </div>
  );
}

function Review({ initial, projects, unsorted }: { initial: Group[]; projects: DesignProjectDTO[]; unsorted: number }) {
  const qc = useQueryClient();
  const [groups, setGroups] = useState<Group[]>(initial);
  const headings = useRef(new Map<string, HTMLElement>());
  const statusRef = useRef<HTMLSpanElement>(null);

  const update = (key: string, f: (g: Group) => Group) => setGroups((gs) => gs.map((g) => (g.key === key ? f(g) : g)));

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: projectsKey });
    await qc.invalidateQueries({ queryKey: ["design-sessions"] });
  };

  const focusNext = (key: string) => {
    const open = groups.filter((g) => g.state === "open" && g.key !== key);
    const order = groups.map((g) => g.key);
    const next = open.find((g) => order.indexOf(g.key) > order.indexOf(key)) ?? open[0];
    if (next) headings.current.get(next.key)?.focus();
    // the last group: the Place button is gone, so focus lands on the progress line
    else requestAnimationFrame(() => statusRef.current?.focus());
  };

  const place = async (g: Group) => {
    const rows = g.rows.filter((r) => r.checked);
    if (!rows.length) return;
    update(g.key, (x) => ({ ...x, state: "saving" }));
    try {
      let project: { id: string; name: string } | undefined =
        g.made && g.made.id === g.target ? g.made : projects.find((p) => p.id === g.target);
      if (!project) {
        project = await api<{ id: string; name: string }>("/api/design/projects", {
          method: "POST",
          json: { name: g.newName.trim() },
        });
        // a retry after a failed Place reuses it instead of making a second one
        const made = project;
        update(g.key, (x) => ({ ...x, target: made.id, made }));
      }
      const created = g.made?.id === project.id || g.target === "new";
      // each session's repos as they are now, for Undo
      const before = new Map<string, DesignRepo[]>();
      for (const r of rows)
        before.set(r.sessionId, (await api<DesignSessionDTO>(`/api/design/sessions/${r.sessionId}`)).repos);
      for (const r of rows) {
        const repos =
          r.repos.length > 1
            ? r.repos
            : r.repo
              ? [r.repos.find((x) => x.name === r.repo) ?? { key: `local:${r.repo}`, name: r.repo }]
              : [];
        await api(`/api/design/sessions/${r.sessionId}`, {
          method: "PATCH",
          json: { projectId: project.id, repos },
        });
      }
      const placed: Placed = {
        projectId: project.id,
        projectName: project.name,
        created,
        sessions: rows.map((r) => ({ id: r.sessionId, repos: before.get(r.sessionId) ?? [] })),
        left: g.rows.length - rows.length,
      };
      // M3: the group fades and folds into its "placed" line (CSS); with reduced motion it is replaced at once
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      update(g.key, (x) => ({ ...x, state: reduce ? "placed" : "placing", placed }));
      focusNext(g.key);
      await refresh();
    } catch (err) {
      update(g.key, (x) => ({ ...x, state: "open" }));
      toast.error(err instanceof Error ? err.message : "Could not place these sessions");
      await refresh();
    }
  };

  const undo = async (g: Group) => {
    const p = g.placed;
    if (!p) return;
    update(g.key, (x) => ({ ...x, state: "saving" }));
    try {
      for (const s of p.sessions)
        await api(`/api/design/sessions/${s.id}`, { method: "PATCH", json: { projectId: null, repos: s.repos } });
      if (p.created) await api(`/api/design/projects/${p.projectId}`, { method: "DELETE" }).catch(() => {});
      // the project it made is gone: placing again makes a new one
      update(g.key, (x) => ({
        ...x,
        state: "open",
        placed: undefined,
        ...(p.created ? { target: "new", made: undefined } : {}),
      }));
      toast(`Back in Unsorted: ${p.sessions.length} session${p.sessions.length === 1 ? "" : "s"}`);
    } catch (err) {
      update(g.key, (x) => ({ ...x, state: "placed" }));
      toast.error(err instanceof Error ? err.message : "Could not undo");
      await refresh();
      return;
    }
    await refresh();
    // After the refresh: it re-renders the review (from "All sorted." back to the groups) and would drop focus set before.
    requestAnimationFrame(() => headings.current.get(g.key)?.focus());
  };

  const placedCount = groups.filter((g) => g.state === "placed" || g.state === "placing").length;
  const total = groups.length;
  const pct = total ? Math.round((placedCount / total) * 100) : 0;

  if (unsorted === 0 && placedCount === 0)
    return <p className="text-sm text-ink-muted">All sorted. Every session is in a project.</p>;
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 text-sm text-ink-secondary">
        <span
          ref={statusRef}
          tabIndex={-1}
          role="status"
          aria-live="polite"
          className="rounded-md tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid"
        >
          {unsorted === 0
            ? "All sorted."
            : `${placedCount} of ${total} group${total === 1 ? "" : "s"} placed · ${unsorted} session${unsorted === 1 ? "" : "s"} left`}
        </span>
        <span aria-hidden className="h-1 min-w-40 flex-1 overflow-hidden rounded-full bg-surface-raised">
          <span className="block h-full bg-ink-secondary" style={{ width: `${pct}%` }} />
        </span>
      </div>
      {groups.map((g) => (
        <GroupBlock
          key={g.key}
          group={g}
          first={g.key === groups.find((x) => x.state === "open" || x.state === "saving")?.key}
          projects={projects}
          headingRef={(el) => {
            if (el) headings.current.set(g.key, el);
            else headings.current.delete(g.key);
          }}
          onChange={(f) => update(g.key, f)}
          onPlace={() => void place(g)}
          onUndo={() => void undo(g)}
          onFolded={() => update(g.key, (x) => (x.state === "placing" ? { ...x, state: "placed" } : x))}
        />
      ))}
    </>
  );
}

function GroupBlock({
  group: g,
  first,
  projects,
  headingRef,
  onChange,
  onPlace,
  onUndo,
  onFolded,
}: {
  group: Group;
  /** The first group left to place: its button is the page's one primary. */
  first: boolean;
  projects: DesignProjectDTO[];
  headingRef: (el: HTMLElement | null) => void;
  onChange: (f: (g: Group) => Group) => void;
  onPlace: () => void;
  onUndo: () => void;
  onFolded: () => void;
}) {
  const [expanded, setExpanded] = useState(g.rows.length <= 6);
  // M3 needs the "placing" state to fold; a stuck transition (a hidden tab) still ends it
  useEffect(() => {
    if (g.state !== "placing") return;
    const t = setTimeout(onFolded, 600);
    return () => clearTimeout(t);
  }, [g.state, onFolded]);

  const checked = g.rows.filter((r) => r.checked).length;
  const existing = projects.find((p) => p.id === g.target);
  const name = existing?.name ?? g.newName.trim();
  const repoOptions = [
    ...new Set([...g.rows.flatMap((r) => r.repos.map((x) => x.name)), ...(existing?.repos.map((x) => x.name) ?? [])]),
  ];
  const id = `group-${g.key.replace(/[^a-z0-9]+/gi, "-")}`;
  const busy = g.state === "saving";

  if (g.state === "placed" && g.placed)
    return (
      <div className="edge-light flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-2xl plate py-3 pr-3 pl-4 text-sm text-ink-secondary">
        <Check className="size-4 text-success" aria-hidden />
        <span className="min-w-0 flex-1">
          {g.placed.sessions.length} placed in {g.placed.projectName}
          {g.placed.left > 0 && <span className="text-ink-muted"> · {g.placed.left} left in Unsorted</span>}
        </span>
        <Button size="sm" variant="ghost" onClick={onUndo} className="[@media(pointer:coarse)]:h-11">
          Undo
        </Button>
      </div>
    );

  return (
    <div
      className={cn(
        "grid transition-[grid-template-rows] delay-[60ms] duration-200 ease-[cubic-bezier(.23,1,.32,1)] motion-reduce:transition-none",
        g.state === "placing" ? "grid-rows-[0fr]" : "grid-rows-[1fr]",
      )}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && e.propertyName === "grid-template-rows") onFolded();
      }}
    >
      <div
        className={cn(
          "min-h-0 overflow-hidden transition-opacity duration-[120ms] ease-out motion-reduce:transition-none",
          g.state === "placing" && "opacity-0",
        )}
      >
        <fieldset aria-labelledby={id} disabled={busy} className="edge-light min-w-0 rounded-2xl plate p-4">
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2
              id={id}
              ref={headingRef}
              tabIndex={-1}
              className="rounded-md text-[18px] font-medium tracking-[-0.01em] text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid"
            >
              {g.label}
              <span className="ml-1.5 text-[13px] font-normal text-ink-muted">
                {g.rows.length} session{g.rows.length === 1 ? "" : "s"}
              </span>
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-muted max-sm:w-full sm:ml-auto">
              <span id={`${id}-put`}>Put in</span>
              <Select value={g.target} onValueChange={(v) => onChange((x) => ({ ...x, target: v }))}>
                <SelectTrigger
                  size="sm"
                  aria-labelledby={`${id}-put`}
                  className="bg-surface-raised text-ink [@media(pointer:coarse)]:h-11"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="new">New project</SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {g.target === "new" && (
                <Input
                  aria-label="New project’s name"
                  value={g.newName}
                  maxLength={100}
                  placeholder="Name"
                  onChange={(e) => onChange((x) => ({ ...x, newName: e.target.value }))}
                  className="h-8 w-44 bg-surface-raised text-[13px] hover:bg-surface-raised [@media(pointer:coarse)]:h-11"
                />
              )}
            </div>
          </div>
          {existing && g.key !== existing.name.toLowerCase() && (
            <p className="mb-2 text-[13px] text-ink-muted">
              Into an existing project: these join {existing.name}
              {g.key !== NONE ? ` as repo ${g.label}` : ""} unless you change a row’s repo.
            </p>
          )}
          <ul className="divide-y divide-divider">
            {(expanded ? g.rows : g.rows.slice(0, 4)).map((r) => (
              <li
                key={r.sessionId}
                className="grid grid-cols-[18px_minmax(0,1fr)] items-center gap-x-3 gap-y-1 px-2 py-2.5 sm:grid-cols-[18px_minmax(0,1fr)_auto]"
              >
                <Checkbox
                  id={`row-${r.sessionId}`}
                  checked={r.checked}
                  onCheckedChange={(v) =>
                    onChange((x) => ({
                      ...x,
                      rows: x.rows.map((y) => (y.sessionId === r.sessionId ? { ...y, checked: v === true } : y)),
                    }))
                  }
                />
                <label
                  htmlFor={`row-${r.sessionId}`}
                  className={cn(
                    "line-clamp-2 text-sm [overflow-wrap:anywhere] sm:line-clamp-1",
                    r.checked ? "text-ink" : "text-ink-muted",
                  )}
                >
                  {r.title}
                </label>
                <p className="col-start-2 text-xs [overflow-wrap:anywhere] text-ink-subtle sm:row-start-2">
                  <span className="font-mono">was “{r.targetProject || "nothing"}”</span>
                  {r.fromRepoName && <span className="text-warning"> · guessed from the repo name alone</span>}
                  {!r.project && <span className="text-warning"> · no guess: choose where it goes</span>}
                </p>
                <div className="col-start-2 sm:col-start-3 sm:row-span-2 sm:row-start-1">
                  {r.repos.length > 1 ? (
                    <span className="text-xs text-ink-secondary">{r.repos.map((x) => x.name).join(", ")}</span>
                  ) : (
                    <Select
                      value={r.repo || NONE}
                      onValueChange={(v) =>
                        onChange((x) => ({
                          ...x,
                          rows: x.rows.map((y) =>
                            y.sessionId === r.sessionId ? { ...y, repo: v === NONE ? "" : v } : y,
                          ),
                        }))
                      }
                    >
                      <SelectTrigger
                        size="sm"
                        aria-label={`Repo for ${r.title}`}
                        className="h-[30px] bg-surface-raised pl-3 text-xs [@media(pointer:coarse)]:h-11"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {repoOptions.map((n) => (
                          <SelectItem key={n} value={n}>
                            {n}
                          </SelectItem>
                        ))}
                        <SelectItem value={NONE}>No repo</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {!expanded && (
            <Button
              size="sm"
              variant="ghost"
              className="mt-1 [@media(pointer:coarse)]:h-11"
              onClick={() => setExpanded(true)}
            >
              Show {g.rows.length - 4} more
            </Button>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-ink-muted">
            <span className="tabular-nums">
              {checked} of {g.rows.length} checked
              {checked < g.rows.length && " · unchecked ones stay in Unsorted"}
            </span>
            <Button
              size="sm"
              variant={first ? "default" : "secondary"}
              disabled={!checked || !name || busy}
              onClick={onPlace}
              className="ml-auto max-sm:h-11 max-sm:w-full"
            >
              {busy && <Working />}
              {name ? `Place ${checked} in ${name}` : "Name the project to place"}
            </Button>
          </div>
        </fieldset>
      </div>
    </div>
  );
}
