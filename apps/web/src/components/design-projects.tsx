"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Ellipsis, Folder, GitMerge, Pencil } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { DesignProjectDTO, DesignSessionDTO } from "@pivot/core/types";
import { Working } from "@/components/brand";
import {
  placeHref,
  projectsKey,
  SessionCard,
  tilde,
  useDesignProjects,
  useDesignSessions,
} from "@/components/design-project-bits";
import { SortReview } from "@/components/design-sort";
import { WALL } from "@/components/resource-card";
import { chip } from "@/components/tags-panel";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
 * Design sessions (design session 1b793901, "Two modes", approved 2026-12-29): a tab per project (`?project=`), the
 * project's repos as chips (`?repo=`), and the sessions as cards, those waiting for the owner first. The Unsorted tab
 * is the Sort old sessions review.
 */

const NO_REPO = "No repo";
/** Cards drawn before "Show all": each picture is a page of its own. */
const FIRST = 24;

/** The page: a tab per project, then the sessions waiting for you and everything else, three to a row. */
export function DesignSessionsView() {
  const sp = useSearchParams();
  const asked = sp.get("project") ?? "all";
  const repo = sp.get("repo") ?? "";
  const oldest = sp.get("sort") === "oldest";
  const { data, isLoading } = useDesignProjects();
  const projects = data?.projects ?? [];
  const unsorted = data?.unsorted ?? 0;
  const project = projects.find((p) => p.id === asked);
  const total = projects.reduce((n, p) => n + p.sessionCount, 0) + unsorted;
  // a merged or unknown project falls back to All
  const chosen = asked === "unsorted" ? "unsorted" : (project?.id ?? "all");
  const keep = (href: string) => (oldest ? `${href}${href.includes("?") ? "&" : "?"}sort=oldest` : href);

  // a tab past the edge of a narrow screen comes into view when it is the one open, once the others are in
  const tabs = useRef<HTMLElement>(null);
  useEffect(() => {
    tabs.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [chosen, projects.length, unsorted]);

  return (
    <div className="px-4 pt-3 pb-20 md:px-5 lg:px-7">
      <h1 className="sr-only">Design sessions</h1>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <nav
          ref={tabs}
          aria-label="Projects"
          data-project-tabs
          className="-mx-4 flex max-w-[100vw] min-w-0 [scrollbar-width:none] overflow-x-auto px-4 md:mx-0 md:px-0"
        >
          <span className="flex gap-0.5 rounded-full bg-surface p-0.5">
            <ProjectTab href={keep("/design")} on={chosen === "all"} label="All" n={total} />
            {projects.map((p) => (
              <ProjectTab
                key={p.id}
                href={keep(placeHref(p.id))}
                on={chosen === p.id}
                label={p.name}
                n={p.sessionCount}
              />
            ))}
            {/* Kept while it is the page shown, so placing the last group doesn't leave the tabs with no current one. */}
            {(unsorted > 0 || chosen === "unsorted") && (
              <ProjectTab href={keep(placeHref(null))} on={chosen === "unsorted"} label="Unsorted" n={unsorted} />
            )}
          </span>
        </nav>
        {chosen !== "unsorted" && (
          <div className="ml-auto flex items-center gap-1">
            {project && <ProjectMenu key={project.id} project={project} projects={projects} />}
            <SortMenu oldest={oldest} />
          </div>
        )}
      </div>
      {isLoading ? (
        <CardSkeleton />
      ) : chosen === "unsorted" ? (
        <div className="mt-6 max-w-[1000px]">
          <SortReview projects={projects} unsorted={unsorted} />
        </div>
      ) : (
        <Sessions key={`${chosen}/${repo}`} project={project} repo={repo} oldest={oldest} />
      )}
    </div>
  );
}

const pill =
  "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] whitespace-nowrap text-ink-muted transition-colors duration-(--t-fast) outline-none hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid aria-[current]:bg-selected aria-[current]:text-ink aria-[current]:lit lg:h-8";

function ProjectTab({ href, on, label, n }: { href: string; on: boolean; label: string; n: number }) {
  return (
    <Link href={href} aria-current={on ? "page" : undefined} className={pill}>
      <span className="max-w-[220px] truncate">{label}</span>
      <span className="text-[13px] tabular-nums">{n}</span>
    </Link>
  );
}

function SortMenu({ oldest }: { oldest: boolean }) {
  const router = useRouter();
  const sp = useSearchParams();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="text-ink max-lg:h-11">
          {oldest ? "Oldest first" : "Newest first"} <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuRadioGroup
          value={oldest ? "oldest" : "newest"}
          onValueChange={(v) => {
            const q = new URLSearchParams(sp);
            if (v === "oldest") q.set("sort", "oldest");
            else q.delete("sort");
            router.replace(q.size ? `/design?${q}` : "/design", { scroll: false });
          }}
        >
          <DropdownMenuRadioItem value="newest">Newest first</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="oldest">Oldest first</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CardSkeleton() {
  return (
    <div role="status" className={cn(WALL, "mt-8")}>
      <span className="sr-only">Loading sessions</span>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} aria-hidden>
          <div className="edge-light aspect-[8/5] rounded-2xl plate" />
          <div className="mt-3.5 h-4 w-2/5 rounded bg-surface" />
        </div>
      ))}
    </div>
  );
}

/**
 * Opening a link to a session's place (`#s-<id>`), once the cards are drawn: scroll to its card and mark it landed,
 * which lights it up once (CSS). `:target` can't do it: the cards appear after the URL changed, so the browser never
 * matches it.
 */
function useLandOnCard(ready: boolean) {
  const sp = useSearchParams();
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!ready || !id.startsWith("s-")) return;
    const card = document.getElementById(id);
    if (!card) return;
    card.scrollIntoView({ block: "center" });
    card.removeAttribute("data-landed");
    void card.offsetWidth; // restart the light when the same card is landed on again
    card.setAttribute("data-landed", "");
  }, [ready, sp]);
}

const inRepo = (s: DesignSessionDTO, repo: string) =>
  repo === NO_REPO ? s.repos.length === 0 : s.repos.some((r) => r.name.toLowerCase() === repo.toLowerCase());

/** One project's sessions, or everyone's: those waiting for you first, then the rest. */
function Sessions({ project, repo, oldest }: { project?: DesignProjectDTO; repo: string; oldest: boolean }) {
  const { data, isLoading, error } = useDesignSessions({
    query: project ? `projectId=${encodeURIComponent(project.id)}` : "",
  });
  const all = useMemo(() => data?.sessions ?? [], [data]);
  // the project's repos, the biggest first and "No repo" last; a session in two repos counts in both
  const repos = useMemo(() => {
    const byName = new Map<string, { name: string; n: number }>();
    for (const s of all)
      for (const name of s.repos.length ? s.repos.map((r) => r.name) : [NO_REPO]) {
        const k = name.toLowerCase();
        byName.set(k, { name: byName.get(k)?.name ?? name, n: (byName.get(k)?.n ?? 0) + 1 });
      }
    return [...byName.values()].sort((a, b) => Number(a.name === NO_REPO) - Number(b.name === NO_REPO) || b.n - a.n);
  }, [all]);
  const known = project && repos.some((r) => r.name.toLowerCase() === repo.toLowerCase());
  const picked = known ? repo : "";
  const shown = all.filter((s) => !picked || inRepo(s, picked));
  const rows = oldest ? [...shown].reverse() : shown;
  const waiting = rows.filter((s) => s.waiting);
  const rest = rows.filter((s) => !s.waiting);
  const [every, setEvery] = useState(false);
  // a link to a session further down the list draws them all, so there is a card to land on
  const landing = typeof window === "undefined" ? "" : window.location.hash.slice(3);
  const full = every || rest.findIndex((s) => s.id === landing) >= FIRST;
  useLandOnCard(!isLoading);

  if (isLoading) return <CardSkeleton />;
  if (error)
    return (
      <p role="alert" className="mt-8 text-sm text-danger">
        The sessions didn’t load: {error.message}
      </p>
    );
  if (!all.length)
    return (
      <div className="edge-light mt-8 grid min-h-[260px] place-content-center gap-1.5 rounded-2xl plate p-8 text-center">
        <p className="text-[15px] font-medium text-ink">
          {project ? `No sessions in ${project.name}` : "No design sessions yet"}
        </p>
        <p className="max-w-[46ch] text-[14px] text-ink-muted">
          {project
            ? "Move one here from its page, or merge this project into another."
            : "Ask Claude Code to design a screen with the pivot:design skill. Its brief and mockups show up here."}
        </p>
      </div>
    );
  return (
    <>
      {project && repos.length > 1 && (
        <nav aria-label="Repo" className="mt-4 flex flex-wrap gap-1.5">
          <RepoChip href={placeHref(project.id)} on={!picked} label="Every repo" n={all.length} />
          {repos.map((r) => (
            <RepoChip
              key={r.name}
              href={placeHref(project.id, r.name)}
              on={picked.toLowerCase() === r.name.toLowerCase()}
              label={r.name}
              n={r.n}
            />
          ))}
        </nav>
      )}
      <Cards title="Waiting for you" sessions={waiting} total={waiting.length} showProject={!project} />
      <Cards
        title={waiting.length ? "Everything else" : "Sessions"}
        sessions={full ? rest : rest.slice(0, FIRST)}
        total={rest.length}
        showProject={!project}
      />
      {!full && rest.length > FIRST && (
        <div className="mt-8 flex justify-center">
          <Button variant="secondary" className="max-lg:h-11" onClick={() => setEvery(true)}>
            Show all {rest.length}
          </Button>
        </div>
      )}
    </>
  );
}

function Cards({
  title,
  sessions,
  total,
  showProject,
}: {
  title: string;
  sessions: DesignSessionDTO[];
  total: number;
  showProject: boolean;
}) {
  if (!sessions.length) return null;
  return (
    <section aria-label={title} className="mt-6 not-first-of-type:mt-10">
      <h2 className="mb-3 flex items-baseline gap-2 text-[16px] leading-6 text-ink">
        {title} <span className="text-[13px] text-ink-muted tabular-nums">{total}</span>
      </h2>
      <ul className={WALL}>
        {sessions.map((s) => (
          <SessionCard key={s.id} session={s} showProject={showProject} />
        ))}
      </ul>
    </section>
  );
}

function RepoChip({ href, on, label, n }: { href: string; on: boolean; label: string; n: number }) {
  return (
    <Link
      href={href}
      aria-current={on ? "true" : undefined}
      className={cn(chip, on && "bg-inverse font-medium text-on-inverse hover:bg-inverse hover:text-on-inverse")}
    >
      {label}
      <span className="text-[13px] tabular-nums opacity-75">{n}</span>
    </Link>
  );
}

/** What can be done to a project: rename it, merge it into another, see its folders. */
function ProjectMenu({ project: p, projects }: { project: DesignProjectDTO; projects: DesignProjectDTO[] }) {
  const [dialog, setDialog] = useState<"rename" | "merge" | "folders" | null>(null);
  const more = useRef<HTMLButtonElement>(null);
  const set = (d: typeof dialog) => (open: boolean) => setDialog(open ? d : null);
  // a merge ends here, on the project it went into: its menu takes focus, as the old project's is gone
  useEffect(() => {
    if (!sessionStorage.getItem(MERGED_HERE)) return;
    sessionStorage.removeItem(MERGED_HERE);
    more.current?.focus();
  }, []);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button ref={more} size="icon" variant="ghost" aria-label={`${p.name} actions`} className="max-lg:size-11">
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={6} className="w-56">
          <DropdownMenuItem onSelect={() => setDialog("rename")}>
            <Pencil /> Rename…
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("merge")} disabled={projects.length < 2}>
            <GitMerge /> Merge into…
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("folders")}>
            <Folder /> Folders
            <span className="ml-auto text-xs text-ink-muted">{p.paths.length || "none"}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <RenameDialog open={dialog === "rename"} onOpenChange={set("rename")} project={p} returnFocus={more} />
      <MergeDialog
        open={dialog === "merge"}
        onOpenChange={set("merge")}
        project={p}
        projects={projects}
        returnFocus={more}
      />
      <FoldersDialog open={dialog === "folders"} onOpenChange={set("folders")} project={p} returnFocus={more} />
    </>
  );
}

/** Set by a merge just before it opens the project it went into. */
const MERGED_HERE = "pivot:merged-here";

function RenameDialog({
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
  const qc = useQueryClient();
  const [name, setName] = useState(p.name);
  const [saving, setSaving] = useState(false);
  const clean = name.trim();
  const save = async () => {
    if (!clean || saving) return;
    if (clean === p.name) return onOpenChange(false);
    setSaving(true);
    try {
      await api(`/api/design/projects/${p.id}`, { method: "PATCH", json: { name: clean } });
      await qc.invalidateQueries({ queryKey: projectsKey });
      await qc.invalidateQueries({ queryKey: ["design-sessions"] });
      onOpenChange(false);
      toast(`Renamed to ${clean}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not rename the project");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setName(p.name);
        onOpenChange(o);
      }}
    >
      <DialogContent
        className="sm:max-w-sm"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          returnFocus.current?.focus();
        }}
      >
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <DialogHeader>
            <DialogTitle>Rename {p.name}</DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            aria-label="Project name"
            value={name}
            onFocus={(e) => e.currentTarget.select()}
            maxLength={100}
            onChange={(e) => setName(e.target.value)}
          />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!clean || saving}>
              {saving && <Working />} Rename
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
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
      sessionStorage.setItem(MERGED_HERE, "1");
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
          // after a merge the target project's menu takes focus instead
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
          {/* a plain Button: AlertDialogAction would close the dialog before the merge has gone through */}
          <Button disabled={!target || saving} onClick={() => void merge()}>
            {saving && <Working />}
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
                className="flex items-center gap-2 rounded-md bg-surface-raised px-3 py-2 font-mono text-[13px] [overflow-wrap:anywhere] text-ink-secondary"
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
