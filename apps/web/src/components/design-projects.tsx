"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Ellipsis, Folder, GitMerge, Loader2, Pencil } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { DesignProjectDTO, DesignSessionDTO } from "@pivot/core/types";
import {
  Count,
  INVERSE,
  placeHref,
  projectsKey,
  SessionRow,
  tilde,
  useDesignProjects,
} from "@/components/design-project-bits";
import { SortReview } from "@/components/design-sort";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

/*
 * Design sessions grouped by project › repo (direction "Project rail", design session e927153c, approved 2026-12-11).
 * A rail lists All sessions, each project and Unsorted; the pane shows the one chosen (`?project=`), its repos as
 * filter pills (`?repo=`), and Unsorted turns it into the Sort old sessions review. Below lg the rail is a picker.
 */

const DISPLAY = "text-[clamp(44px,6vw,72px)] leading-[0.96] font-medium tracking-[-0.045em]";
const NO_REPO = "No repo";

function useSessions(query: string) {
  return useQuery({
    queryKey: ["design-sessions", query],
    queryFn: () => api<{ sessions: DesignSessionDTO[] }>(`/api/design/sessions?${query}`),
  });
}

/** The page: the rail (or its picker) and the chosen pane. */
export function DesignSessionsView() {
  const sp = useSearchParams();
  const chosen = sp.get("project") ?? "all";
  const repo = sp.get("repo") ?? "";
  const { data, isLoading } = useDesignProjects();
  const projects = data?.projects ?? [];
  const unsorted = data?.unsorted ?? 0;
  const project = projects.find((p) => p.id === chosen);
  const total = projects.reduce((n, p) => n + p.sessionCount, 0) + unsorted;
  // a merged or unknown project falls back to All
  const view = chosen === "unsorted" ? "unsorted" : project ? "project" : "all";

  return (
    <div className="mx-auto grid max-w-[1240px] gap-x-12 px-4 pt-8 pb-16 md:px-10 lg:grid-cols-[240px_minmax(0,1fr)] lg:pt-10">
      <Rail chosen={view === "project" ? chosen : view} projects={projects} unsorted={unsorted} total={total} />
      <div className="min-w-0">
        <Picker
          chosen={view === "project" ? chosen : view}
          label={view === "project" ? project!.name : view === "unsorted" ? "Unsorted" : "All sessions"}
          count={view === "project" ? project!.sessionCount : view === "unsorted" ? unsorted : total}
          projects={projects}
          unsorted={unsorted}
          total={total}
        />
        {isLoading ? (
          <Loader2 className="size-4 animate-spin text-ink-muted" aria-label="Loading" />
        ) : view === "project" ? (
          <ProjectPane key={project!.id} project={project!} projects={projects} repo={repo} />
        ) : view === "unsorted" ? (
          <SortReview projects={projects} unsorted={unsorted} />
        ) : (
          <AllPane projects={projects} unsorted={unsorted} />
        )}
      </div>
    </div>
  );
}

const railRow =
  "flex min-h-9 items-center gap-2 rounded-[10px] px-2.5 text-[14px] text-ink-secondary outline-none transition-colors duration-150 hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid aria-[current=page]:bg-surface-raised aria-[current=page]:font-medium aria-[current=page]:text-ink";

function Rail({
  chosen,
  projects,
  unsorted,
  total,
}: {
  chosen: string;
  projects: DesignProjectDTO[];
  unsorted: number;
  total: number;
}) {
  const current = (k: string) => (chosen === k ? ("page" as const) : undefined);
  return (
    <nav
      aria-label="Design session projects"
      className="sticky top-[calc(var(--topbar-h)+24px)] hidden flex-col gap-0.5 self-start lg:flex"
    >
      <p className="mb-3.5 ml-2.5 text-[22px] font-medium tracking-[-0.02em] text-ink">Design sessions</p>
      <Link href="/design?project=all" aria-current={current("all")} className={railRow}>
        <span className="min-w-0 flex-1 truncate">All sessions</span>
        <Count n={total} />
      </Link>
      {projects.length > 0 && <p className="mt-3.5 mb-1 ml-2.5 text-xs font-medium text-ink-muted">Projects</p>}
      {projects.map((p) => (
        <Link key={p.id} href={placeHref(p.id)} aria-current={current(p.id)} title={p.name} className={railRow}>
          <span className="min-w-0 flex-1 truncate">{p.name}</span>
          <Count n={p.sessionCount} />
        </Link>
      ))}
      {/* Kept while it is the page shown, so placing the last group doesn't leave the rail with no current row. */}
      {(unsorted > 0 || chosen === "unsorted") && (
        <>
          <Link href={placeHref(null)} aria-current={current("unsorted")} className={cn(railRow, "mt-0.5")}>
            <span className="min-w-0 flex-1 truncate">Unsorted</span>
            <Count n={unsorted} className="text-warning" />
          </Link>
          {unsorted > 0 && <p className="mt-0.5 ml-2.5 text-xs text-ink-subtle">Not in a project yet</p>}
        </>
      )}
    </nav>
  );
}

/** Below lg, the rail as one pill that opens a menu of the same entries. */
function Picker({
  chosen,
  label,
  count,
  projects,
  unsorted,
  total,
}: {
  /** "all", "unsorted" or a project's id. */
  chosen: string;
  label: string;
  count: number;
  projects: DesignProjectDTO[];
  unsorted: number;
  total: number;
}) {
  const router = useRouter();
  return (
    <div className="mb-5 flex items-center gap-2.5 lg:hidden">
      <span className="text-[13px] text-ink-muted">Design sessions</span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="secondary"
            aria-label={`Design sessions: ${label}, ${count} session${count === 1 ? "" : "s"}`}
            className="h-11 max-w-[60vw] text-ink"
          >
            <span className="truncate">{label}</span> · <span className="tabular-nums">{count}</span>
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuRadioGroup
            value={chosen}
            onValueChange={(v) =>
              router.push(v === "all" ? "/design?project=all" : placeHref(v === "unsorted" ? null : v))
            }
          >
            <DropdownMenuRadioItem value="all" className="min-h-11 pr-8">
              <span className="flex-1">All sessions</span>
              <Count n={total} />
            </DropdownMenuRadioItem>
            {projects.map((p) => (
              <DropdownMenuRadioItem key={p.id} value={p.id} className="min-h-11 pr-8">
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                <Count n={p.sessionCount} />
              </DropdownMenuRadioItem>
            ))}
            {(unsorted > 0 || chosen === "unsorted") && (
              <DropdownMenuRadioItem value="unsorted" className="min-h-11 pr-8">
                <span className="flex-1">Unsorted</span>
                <Count n={unsorted} className="text-warning" />
              </DropdownMenuRadioItem>
            )}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/**
 * Opening a link to a session's place (`#s-<id>`), once the rows are drawn: scroll to its row and mark it landed, which
 * lights it up once (CSS). `:target` can't do it: the rows appear after the URL changed, so the browser never matches it.
 */
function useLandOnRow(ready: boolean) {
  const sp = useSearchParams();
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!ready || !id.startsWith("s-")) return;
    const row = document.getElementById(id);
    if (!row) return;
    row.scrollIntoView({ block: "center" });
    row.removeAttribute("data-landed");
    void row.offsetWidth; // restart the light when the same row is landed on again
    row.setAttribute("data-landed", "");
  }, [ready, sp]);
}

/** Every project in a section with its latest sessions, then Unsorted. */
function AllPane({ projects, unsorted }: { projects: DesignProjectDTO[]; unsorted: number }) {
  const { data, isLoading } = useSessions("limit=200");
  const sessions = data?.sessions ?? [];
  useLandOnRow(!isLoading);
  const SHOWN = 5;
  const groups = [
    ...projects.map((p) => ({
      id: p.id as string | null,
      name: p.name,
      count: p.sessionCount,
      rows: sessions.filter((s) => s.project?.id === p.id),
    })),
    ...(unsorted ? [{ id: null, name: "Unsorted", count: unsorted, rows: sessions.filter((s) => !s.project) }] : []),
  ].filter((g) => g.count > 0);
  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <h1 className={DISPLAY}>All sessions</h1>
        <p className="max-w-[68ch] text-sm text-ink-muted">
          Briefs and decisions from Claude Code’s design work, kept here instead of in the project’s repository. Grouped
          by the folder each Claude Code session was opened in, then by repo.
        </p>
      </div>
      {unsorted > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[14px] bg-surface py-3 pr-3 pl-4"
        >
          <span aria-hidden className="size-2 shrink-0 rounded-full bg-warning" />
          <span className="min-w-52 flex-1 text-sm text-ink-secondary">
            {unsorted} session{unsorted === 1 ? " isn’t" : "s aren’t"} in a project yet.
          </span>
          <Button size="sm" asChild className={cn(INVERSE, "[@media(pointer:coarse)]:h-11")}>
            <Link href={placeHref(null)}>Sort old sessions</Link>
          </Button>
        </div>
      )}
      {isLoading ? (
        <Loader2 className="size-4 animate-spin text-ink-muted" aria-label="Loading" />
      ) : groups.length === 0 ? (
        <p className="text-sm text-ink-muted">
          None yet. They appear when the pivot:design skill saves its first brief.
        </p>
      ) : (
        groups.map((g) => (
          <section key={g.id ?? "unsorted"} aria-labelledby={`g-${g.id ?? "unsorted"}`} className="space-y-3">
            <h2 id={`g-${g.id ?? "unsorted"}`} className="flex items-baseline gap-2.5">
              <Link
                href={placeHref(g.id)}
                className="rounded-md text-[22px] font-medium tracking-[-0.02em] text-ink outline-none hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid"
              >
                {g.name}
              </Link>
              <Count n={g.count} className="text-[13px]" />
            </h2>
            <ol className="grid gap-2">
              {g.rows.slice(0, SHOWN).map((s) => (
                <SessionRow
                  key={s.id}
                  session={s}
                  anchor
                  meta={[s.repos.map((r) => r.name).join(", "), s.surface].filter(Boolean).join(" · ")}
                />
              ))}
            </ol>
            {g.count > SHOWN && (
              <Button variant="ghost" size="sm" asChild className="[@media(pointer:coarse)]:h-11">
                <Link href={placeHref(g.id)}>{g.id ? `All ${g.count} in ${g.name}` : `Sort all ${g.count}`}</Link>
              </Button>
            )}
          </section>
        ))
      )}
    </div>
  );
}

/** A project: its name (renamed in place), folders, repo pills and its sessions grouped by repo. */
function ProjectPane({
  project: p,
  projects,
  repo,
}: {
  project: DesignProjectDTO;
  projects: DesignProjectDTO[];
  repo: string;
}) {
  const { data, isLoading } = useSessions(`projectId=${encodeURIComponent(p.id)}&limit=200`);
  const sessions = useMemo(() => data?.sessions ?? [], [data]);
  useLandOnRow(!isLoading);
  const [merging, setMerging] = useState(false);
  const [folders, setFolders] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);

  // repo groups, newest first inside each; a session in two repos is in both
  const groups = useMemo(() => {
    const byName = new Map<string, { name: string; rows: DesignSessionDTO[] }>();
    for (const s of sessions) {
      const names = s.repos.length ? s.repos.map((r) => r.name) : [NO_REPO];
      for (const n of names) {
        const k = n.toLowerCase();
        if (!byName.has(k)) byName.set(k, { name: n, rows: [] });
        byName.get(k)!.rows.push(s);
      }
    }
    // biggest repo first, "No repo" last
    return [...byName.values()].sort(
      (a, b) => Number(a.name === NO_REPO) - Number(b.name === NO_REPO) || b.rows.length - a.rows.length,
    );
  }, [sessions]);
  const shown = repo ? groups.filter((g) => g.name.toLowerCase() === repo.toLowerCase()) : groups;
  const seen = new Set<string>();

  return (
    <div className="space-y-6">
      <div>
        <ProjectTitle
          project={p}
          canMerge={projects.length > 1}
          moreRef={moreRef}
          onMerge={() => setMerging(true)}
          onFolders={() => setFolders(true)}
        />
        <p className="mt-2.5 text-[13px] [overflow-wrap:anywhere] text-ink-subtle">
          {p.paths.length ? (
            <>
              <span className="font-mono">{p.paths.map(tilde).join(", ")}</span> · Claude Code sessions opened in this
              folder file their work here
            </>
          ) : (
            "No folder yet: made from old sessions. A Claude Code session opened in its folder adds it."
          )}
        </p>
      </div>
      {groups.length > 1 && (
        <div role="group" aria-label="Repo" className="flex flex-wrap gap-1.5">
          <RepoPill href={placeHref(p.id)} on={!repo} label="All" n={p.sessionCount} />
          {groups.map((g) => (
            <RepoPill
              key={g.name}
              href={g.name === NO_REPO ? placeHref(p.id, NO_REPO) : placeHref(p.id, g.name)}
              on={repo.toLowerCase() === g.name.toLowerCase()}
              label={g.name}
              n={g.rows.length}
            />
          ))}
        </div>
      )}
      {isLoading ? (
        <Loader2 className="size-4 animate-spin text-ink-muted" aria-label="Loading" />
      ) : sessions.length === 0 ? (
        <p className="text-sm text-ink-muted">No sessions here. Move one from its page, or merge this project.</p>
      ) : (
        shown.map((g) => (
          <section key={g.name} aria-label={shown.length > 1 ? undefined : g.name} className="space-y-2">
            {shown.length > 1 && (
              <h2 className="flex items-baseline gap-2 text-xs font-medium tracking-[0.06em] text-ink-muted uppercase">
                {g.name} <Count n={g.rows.length} />
              </h2>
            )}
            <ol className="grid gap-2">
              {g.rows.map((s) => {
                const first = !seen.has(s.id);
                seen.add(s.id);
                return (
                  <SessionRow
                    key={s.id}
                    session={s}
                    anchor={first}
                    also={s.repos.map((r) => r.name).filter((n) => n.toLowerCase() !== g.name.toLowerCase())}
                  />
                );
              })}
            </ol>
          </section>
        ))
      )}
      <MergeDialog open={merging} onOpenChange={setMerging} project={p} projects={projects} returnFocus={moreRef} />
      <FoldersDialog open={folders} onOpenChange={setFolders} project={p} returnFocus={moreRef} />
    </div>
  );
}

function RepoPill({ href, on, label, n }: { href: string; on: boolean; label: string; n: number }) {
  return (
    <Link
      href={href}
      aria-current={on ? "true" : undefined}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors duration-150 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid [@media(pointer:coarse)]:h-11",
        on ? "bg-inverse text-on-inverse" : "bg-surface text-ink-secondary hover:bg-surface-raised hover:text-ink",
      )}
    >
      {label}
      <span className="font-mono text-[12px] font-normal tabular-nums opacity-75">{n}</span>
    </Link>
  );
}

/** Set by a merge just before it opens the target project, whose title then takes focus (the old pane is gone). */
const FOCUS_TITLE = "pivot:focus-project-title";

/** The project's name at display size, with a pencil that renames it in place and ⋯ for Merge into… and Folders. */
function ProjectTitle({
  project: p,
  moreRef,
  canMerge,
  onMerge,
  onFolders,
}: {
  project: DesignProjectDTO;
  /** False when there is no other project to merge into. */
  canMerge: boolean;
  moreRef: React.RefObject<HTMLButtonElement | null>;
  onMerge: () => void;
  onFolders: () => void;
}) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(p.name);
  const [saving, setSaving] = useState(false);
  const pencil = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!sessionStorage.getItem(FOCUS_TITLE)) return;
    sessionStorage.removeItem(FOCUS_TITLE);
    title.current?.focus();
  }, []);
  const stop = () => {
    setEditing(false);
    requestAnimationFrame(() => pencil.current?.focus());
  };
  const save = async () => {
    const clean = name.trim();
    if (!clean || clean === p.name) return stop();
    setSaving(true);
    try {
      await api(`/api/design/projects/${p.id}`, { method: "PATCH", json: { name: clean } });
      await qc.invalidateQueries({ queryKey: projectsKey });
      await qc.invalidateQueries({ queryKey: ["design-sessions"] });
      toast(`Renamed to ${clean}`);
      stop();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not rename the project");
    } finally {
      setSaving(false);
    }
  };

  if (editing)
    return (
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <h1 className="sr-only">{p.name}</h1>
        <Input
          autoFocus
          aria-label="Project name"
          value={name}
          onFocus={(e) => e.currentTarget.select()}
          maxLength={100}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              setName(p.name);
              stop();
            }
          }}
          className="h-16 w-full max-w-[420px] rounded-[14px] text-[clamp(32px,4vw,48px)] font-medium tracking-[-0.04em]"
        />
        <Button type="submit" size="sm" disabled={saving} className={cn(INVERSE, "[@media(pointer:coarse)]:h-11")}>
          {saving && <Loader2 className="animate-spin" />} Save
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="[@media(pointer:coarse)]:h-11"
          onClick={() => {
            setName(p.name);
            stop();
          }}
        >
          Cancel
        </Button>
      </form>
    );

  return (
    <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
      <h1
        ref={title}
        tabIndex={-1}
        className={cn(
          DISPLAY,
          "min-w-0 rounded-lg [overflow-wrap:anywhere] outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-text focus-visible:outline-solid",
        )}
      >
        {p.name}
      </h1>
      <span className="mb-1.5 flex gap-1">
        <Button
          ref={pencil}
          size="icon-sm"
          variant="ghost"
          aria-label={`Rename ${p.name}`}
          onClick={() => {
            setName(p.name);
            setEditing(true);
          }}
          className="text-ink-muted [@media(pointer:coarse)]:size-11"
        >
          <Pencil />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              ref={moreRef}
              size="icon-sm"
              variant="ghost"
              aria-label={`${p.name} actions`}
              className="text-ink-muted [@media(pointer:coarse)]:size-11"
            >
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" sideOffset={6} className="w-56">
            <DropdownMenuItem onSelect={onMerge} disabled={!canMerge}>
              <GitMerge /> Merge into…
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onFolders}>
              <Folder /> Folders
              <span className="ml-auto text-xs text-ink-muted">{p.paths.length || "none"}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </span>
    </div>
  );
}

/** Merge a project into another: one-way (no Undo), so it says so and Cancel has focus. */
function MergeDialog({
  open,
  onOpenChange,
  project: p,
  projects,
  returnFocus,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  project: DesignProjectDTO;
  projects: DesignProjectDTO[];
  returnFocus: React.RefObject<HTMLButtonElement | null>;
}) {
  const qc = useQueryClient();
  const router = useRouter();
  const others = projects.filter((x) => x.id !== p.id);
  const [into, setInto] = useState("");
  const [saving, setSaving] = useState(false);
  const merged = useRef(false);
  const target = others.find((x) => x.id === into);
  const merge = async () => {
    if (!target) return;
    setSaving(true);
    try {
      await api(`/api/design/projects/${p.id}`, { method: "PATCH", json: { mergeInto: target.id } });
      await qc.invalidateQueries({ queryKey: projectsKey });
      await qc.invalidateQueries({ queryKey: ["design-sessions"] });
      merged.current = true;
      sessionStorage.setItem(FOCUS_TITLE, "1");
      onOpenChange(false);
      toast(`${p.name} merged into ${target.name}`);
      router.push(placeHref(target.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not merge the project");
    } finally {
      setSaving(false);
    }
  };
  return (
    <AlertDialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setInto("");
        onOpenChange(o);
      }}
    >
      <AlertDialogContent
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          // after a merge the target project's title takes focus instead
          if (!merged.current) returnFocus.current?.focus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Merge {p.name} into another project?</AlertDialogTitle>
          <AlertDialogDescription>
            Its {p.sessionCount} session{p.sessionCount === 1 ? "" : "s"} move there, with their repos
            {p.paths.length ? ", and its folders" : ""}. {p.name} stops being a project and leaves the list.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {others.length ? (
          <label className="grid gap-1.5">
            <span className="text-xs font-medium text-ink-muted">Merge into</span>
            <Select value={into} onValueChange={setInto}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Choose a project" />
              </SelectTrigger>
              <SelectContent>
                {others.map((x) => (
                  <SelectItem key={x.id} value={x.id}>
                    {x.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        ) : (
          <p className="text-sm text-ink-muted">There is no other project to merge into.</p>
        )}
        {target && (
          <p className="text-[13px] text-ink-muted">
            {target.name} keeps its name
            {target.paths.length ? (
              <>
                {" "}
                and folder <span className="font-mono text-ink-secondary">{tilde(target.paths[0])}</span>
              </>
            ) : null}
            . <span className="font-medium text-ink-secondary">This can’t be undone in one step</span>: you’d move the
            sessions back one by one.
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          {/* a plain Button: AlertDialogAction's own variant classes would win over the inverse ones */}
          <Button disabled={!target || saving} onClick={() => void merge()} className={INVERSE}>
            {saving && <Loader2 className="animate-spin" />}
            {target ? `Merge into ${target.name}` : "Merge"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function FoldersDialog({
  open,
  onOpenChange,
  project: p,
  returnFocus,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  project: DesignProjectDTO;
  returnFocus: React.RefObject<HTMLButtonElement | null>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          returnFocus.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{p.name}’s folders</DialogTitle>
          <DialogDescription>
            A Claude Code session opened in one of these folders, or in a folder inside one, files its work here.
          </DialogDescription>
        </DialogHeader>
        {p.paths.length ? (
          <ul className="grid gap-1.5">
            {p.paths.map((x) => (
              <li
                key={x}
                className="flex items-center gap-2 rounded-[12px] bg-surface px-3 py-2 font-mono text-[13px] [overflow-wrap:anywhere] text-ink-secondary"
              >
                <Folder className="size-4 shrink-0 text-ink-muted" aria-hidden />
                {tilde(x)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-muted">
            None yet: this project was made from old sessions. A Claude Code session opened in a folder of the same name
            adds it.
          </p>
        )}
        <p className="text-[13px] text-ink-muted">
          {p.repos.length ? `Repos seen: ${p.repos.map((r) => r.name).join(", ")}.` : "No repos yet."}
        </p>
      </DialogContent>
    </Dialog>
  );
}
