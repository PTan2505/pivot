"use client";

import Link from "next/link";
import { Fragment, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { DesignRepo, DesignSessionDTO } from "@pivot/core/types";
import { INK_CHECK, INVERSE, placeHref, projectsKey, useDesignProjects } from "@/components/design-project-bits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";

/*
 * Where a design session is filed, above its title ("ODIN › console · also website"), and Move to…: another project,
 * a new one or Unsorted, and its repos. Moving is filing, so it has no confirmation step, only an Undo.
 */

const link =
  "rounded-md text-ink-secondary outline-none hover:text-ink hover:underline hover:underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid";

/** The project › repo line above a session's title; each part links to that place in the list. */
export function SessionPlace({ session: s, onMove }: { session: DesignSessionDTO; onMove: () => void }) {
  const [first, ...rest] = s.repos;
  return (
    <nav
      aria-label="Where this session is filed"
      className="flex flex-wrap items-center gap-1.5 text-[13px] text-ink-muted"
    >
      {s.project ? (
        <>
          <Link href={placeHref(s.project.id, undefined, s.id)} className={link}>
            {s.project.name}
          </Link>
          {first && (
            <>
              <span aria-hidden className="text-ink-subtle">
                ›
              </span>
              <Link href={placeHref(s.project.id, first.name, s.id)} className={link}>
                {first.name}
              </Link>
            </>
          )}
          {rest.length > 0 && (
            <span className="text-ink-subtle">
              · also{" "}
              {rest.map((r, i) => (
                <Fragment key={r.key}>
                  {i > 0 && ", "}
                  <Link href={placeHref(s.project!.id, r.name, s.id)} className={link}>
                    {r.name}
                  </Link>
                </Fragment>
              ))}
            </span>
          )}
        </>
      ) : (
        <>
          <Link href={placeHref(null)} className={link}>
            Unsorted
          </Link>
          <span aria-hidden className="text-ink-subtle">
            ·
          </span>
          <button type="button" onClick={onMove} className={link}>
            Move to…
          </button>
        </>
      )}
    </nav>
  );
}

const UNSORTED = "__unsorted";
const NEW = "__new";

/** Move a session to another project (or a new one, or Unsorted) and choose its repos. */
export function MoveSessionDialog({
  session: s,
  open,
  onOpenChange,
  returnFocus,
}: {
  session: DesignSessionDTO;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  returnFocus?: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        onCloseAutoFocus={(e) => {
          if (!returnFocus) return;
          e.preventDefault();
          returnFocus();
        }}
      >
        {/* a fresh form each time it opens, starting from where the session is now */}
        {open && <MoveForm session={s} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function MoveForm({ session: s, onDone }: { session: DesignSessionDTO; onDone: () => void }) {
  const qc = useQueryClient();
  const { data } = useDesignProjects();
  const projects = data?.projects ?? [];
  const startTarget = s.project?.id ?? UNSORTED;
  const [target, setTarget] = useState(startTarget);
  const [newName, setNewName] = useState("");
  const [checked, setChecked] = useState(() => new Set(s.repos.map((r) => r.key)));
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const project = projects.find((p) => p.id === target);
  // the repos to choose from: the target project's, then the session's own
  const choices = [...(project?.repos ?? [])];
  for (const r of s.repos) if (!choices.some((x) => x.key === r.key)) choices.push(r);
  const repos = choices.filter((r) => checked.has(r.key));
  const sameRepos = repos.length === s.repos.length && s.repos.every((r) => checked.has(r.key));
  const changed = target !== startTarget || !sameRepos;
  const ready = changed && (target !== NEW || !!newName.trim()) && !saving;

  const patch = (projectId: string | null, list: DesignRepo[]) =>
    api(`/api/design/sessions/${s.id}`, { method: "PATCH", json: { projectId, repos: list } });
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["design-session", s.id] });
    await qc.invalidateQueries({ queryKey: projectsKey });
    await qc.invalidateQueries({ queryKey: ["design-sessions"] });
  };

  const move = async () => {
    setSaving(true);
    let to: { id: string; name: string } | null = project ? { id: project.id, name: project.name } : null;
    let created = false;
    try {
      if (target === NEW) {
        to = await api<{ id: string; name: string }>("/api/design/projects", {
          method: "POST",
          json: { name: newName.trim() },
        });
        created = true;
      }
      await patch(to?.id ?? null, repos);
      await refresh();
      onDone();
      const where = to ? `${to.name}${repos.length ? ` › ${repos.map((r) => r.name).join(", ")}` : ""}` : "Unsorted";
      const before = { projectId: s.project?.id ?? null, repos: s.repos };
      toast(`Moved to ${where}`, {
        // long enough to reach Undo
        duration: 8000,
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              await patch(before.projectId, before.repos);
              if (created && to) await api(`/api/design/projects/${to.id}`, { method: "DELETE" }).catch(() => {});
              await refresh();
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Could not undo the move");
            }
          },
        },
      });
    } catch (err) {
      // don't leave behind the empty project this move made
      if (created && to) await api(`/api/design/projects/${to.id}`, { method: "DELETE" }).catch(() => {});
      toast.error(err instanceof Error ? err.message : "Could not move the session");
      setSaving(false);
    }
  };

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) void move();
      }}
    >
      <DialogHeader>
        <DialogTitle className="[overflow-wrap:anywhere]">Move “{s.title}”</DialogTitle>
        <DialogDescription>Choose its project and the repos it is for.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <span id="move-project" className="text-xs font-medium text-ink-muted">
          Project
        </span>
        <Select value={target} onValueChange={setTarget}>
          <SelectTrigger aria-labelledby="move-project" className="w-full min-w-0 bg-surface-raised">
            <SelectValue />
          </SelectTrigger>
          <SelectContent
            onCloseAutoFocus={(e) => {
              // "New project…" goes straight to its name field, not back to the Select
              if (target !== NEW) return;
              e.preventDefault();
              // at once, so no early keystroke goes to the Select; the field is drawn by now
              if (nameRef.current) nameRef.current.focus();
              else requestAnimationFrame(() => nameRef.current?.focus());
            }}
          >
            {projects.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
            <SelectItem value={UNSORTED}>Unsorted</SelectItem>
            <SelectSeparator />
            <SelectItem value={NEW}>New project…</SelectItem>
          </SelectContent>
        </Select>
        {target === NEW && (
          <Input
            ref={nameRef}
            aria-label="New project’s name"
            placeholder="Name"
            value={newName}
            maxLength={100}
            onChange={(e) => setNewName(e.target.value)}
            className="mt-1 rounded-full"
          />
        )}
      </div>
      <fieldset className="grid gap-1">
        <legend className="mb-1 text-xs font-medium text-ink-muted">Repos</legend>
        {choices.length ? (
          choices.map((r) => (
            <label
              key={r.key}
              className="flex min-h-9 items-center gap-2.5 text-sm text-ink-secondary [@media(pointer:coarse)]:min-h-11"
            >
              <Checkbox
                checked={checked.has(r.key)}
                onCheckedChange={(v) =>
                  setChecked((c) => {
                    const n = new Set(c);
                    if (v === true) n.add(r.key);
                    else n.delete(r.key);
                    return n;
                  })
                }
                className={INK_CHECK}
              />
              {r.name}
              {r.remote && <span className="truncate font-mono text-xs text-ink-subtle">{r.remote}</span>}
            </label>
          ))
        ) : (
          <p className="text-[13px] text-ink-muted">No repos yet: the session sits in the project.</p>
        )}
      </fieldset>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!ready} className={INVERSE}>
          {saving && <Loader2 className="animate-spin" />} Move
        </Button>
      </DialogFooter>
    </form>
  );
}
