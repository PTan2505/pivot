"use client";

import { Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BUILT_IN_STACK,
  STACK_ROLES,
  type DesignSkillDTO,
  type ResolvedRoleDTO,
  type SkillLabel,
  type StackRole,
  type StackRoles,
} from "@pivot/core/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  api,
  keys,
  useDesignSkills,
  useDesignStacks,
  useInvalidateStack,
  useResolvedStack,
  type DesignStacks,
} from "@/lib/api";
import { cn } from "@/lib/utils";

/** What each role is for, in a few words (the cards and the session page). */
export const ROLE_PURPOSE: Record<StackRole, string> = {
  ux: "UX structure",
  visual: "a page’s look",
  motion: "motion design",
  qa: "audit",
  copy: "the words",
};

const LABEL_NAMES: Record<SkillLabel, string> = {
  ux: "ux",
  visual: "visual",
  motion: "motion",
  qa: "qa",
  copy: "copy",
  reference: "reference",
  other: "other",
  unclassified: "Unclassified",
};
const BY: Record<DesignSkillDTO["labelSource"], string> = { rule: "rule", claude: "Claude", owner: "you" };

type Filter = "unclassified" | "roles" | "reference" | "other";
const FILTERS: { id: Filter; name: string; test: (s: DesignSkillDTO) => boolean }[] = [
  { id: "unclassified", name: "Unclassified", test: (s) => s.label === "unclassified" },
  { id: "roles", name: "Design roles", test: (s) => (STACK_ROLES as readonly string[]).includes(s.label) },
  { id: "reference", name: "Reference", test: (s) => s.label === "reference" },
  { id: "other", name: "Other", test: (s) => s.label === "other" },
];
const PAGE = 60;
const noSubscribe = () => () => {};

/** "3 min ago", "yesterday"… for the last sync. */
function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString();
}

/** Where a resolved role's skill comes from, in words, for the scope on screen. */
function sourceWords(r: ResolvedRoleDTO, project: string) {
  if (r.from === "built-in") return "Built-in";
  if (r.from === "default") return project ? "From Default" : "Set as default";
  if (r.from === "project") return `Set for ${project}`;
  return "This session";
}

/**
 * Whether a role's skill is there: null when it is, or no sync has happened yet (nothing to compare with), otherwise
 * the words to show. Claude skips a role whose skill isn't installed: nothing stands in for it.
 */
export function roleProblem(r: ResolvedRoleDTO, skills: DesignSkillDTO[] | undefined, syncedAt: string | null) {
  if (!r.skill || r.installed || !syncedAt) return null;
  return skills?.some((s) => s.name === r.skill && s.missing) ? "Missing" : "Not installed";
}

/**
 * Settings › Design stack (docs/skill-stack-plan.md): which skill does each specialist job in /pivot:design and
 * /pivot:redesign, as a default and per project, and the label of every synced skill. Changes save as they are picked.
 */
export function DesignStackSection() {
  const skillsQ = useDesignSkills();
  const stacksQ = useDesignStacks();
  const invalidate = useInvalidateStack();
  const sectionRef = useRef<HTMLElement>(null);
  // ?stack=<project> (the session page's link) picks the project until the owner picks another
  // (read after hydration: the server has no URL to read, so it renders the default first)
  const urlStack = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).get("stack") ?? "",
    () => "",
  );
  const [picked, setScope] = useState<string | null>(null);
  const scope = picked ?? urlStack;
  const [open, setOpen] = useState<StackRole | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(0);
  const [announce, setAnnounce] = useState("");
  const qc = useQueryClient();
  // saves go one after another, so the last pick wins; the cache shows each pick at once
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(0);
  const say = (msg: string) => {
    // cleared first, so the same words twice are announced twice
    setAnnounce("");
    requestAnimationFrame(() => setAnnounce(msg));
  };
  const resolved = useResolvedStack(scope);
  const listId = useId();

  const skills = skillsQ.data?.skills;
  const syncedAt = skillsQ.data?.syncedAt ?? null;
  const stacks = stacksQ.data;
  const projects = stacks?.knownProjects ?? [];
  const override = (p: string) => stacks?.projects.find((s) => s.key === p)?.roles ?? {};
  const scopeRoles: StackRoles = scope ? override(scope) : (stacks?.default.roles ?? {});
  const unclassified = skills?.filter((s) => s.label === "unclassified" && !s.missing).length ?? 0;

  // #design-stack scrolls here once the section has loaded
  const loaded = !!stacks && !!skills;
  useEffect(() => {
    if (loaded && window.location.hash === "#design-stack") sectionRef.current?.scrollIntoView({ block: "start" });
  }, [loaded]);

  const sync = async () => {
    setSyncing(true);
    try {
      const r = await api<{ added: number; updated: number; missing: number; needsLabel: unknown[] }>(
        "/api/design/skills/sync",
        { method: "POST", json: {} },
      );
      const parts = [
        r.added && `${r.added} new`,
        r.updated && `${r.updated} changed`,
        r.missing && `${r.missing} gone from disk`,
      ].filter(Boolean);
      const msg = parts.length ? `Synced: ${parts.join(", ")}.` : "Synced: nothing changed.";
      say(msg);
      toast.success(msg);
      invalidate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not sync the skills");
    } finally {
      setSyncing(false);
    }
  };

  /** Shows the new roles at once (the cached stacks), then saves them after any save still running. */
  const saveRoles = (roles: StackRoles, key = scope): Promise<boolean> => {
    qc.setQueryData<DesignStacks>(keys.designStacks, (old) => {
      if (!old) return old;
      if (!key) return { ...old, default: { ...old.default, roles } };
      const others = old.projects.filter((p) => p.key !== key);
      const projects = Object.keys(roles).length
        ? [...others, { scope: "project" as const, key, roles, updatedAt: null }].sort((a, b) =>
            a.key.localeCompare(b.key),
          )
        : others;
      return { ...old, projects };
    });
    pending.current += 1;
    setSaving(pending.current);
    const run = queue.current.then(async () => {
      try {
        await api("/api/design/stacks", {
          method: "PUT",
          json: { scope: key ? "project" : "default", key: key || undefined, roles },
        });
        return true;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not save the stack");
        return false;
      }
    });
    queue.current = run;
    return run.finally(() => {
      // read the server's copy back once the last save is done
      pending.current -= 1;
      setSaving(pending.current);
      if (pending.current === 0) invalidate();
    });
  };

  /** value: a skill name, "none", or "" (the level below decides). */
  const pick = async (role: StackRole, value: string) => {
    // from the cache, which already holds any pick not saved yet
    const now = qc.getQueryData<DesignStacks>(keys.designStacks);
    const base = (scope ? now?.projects.find((p) => p.key === scope)?.roles : now?.default.roles) ?? {};
    const next: StackRoles = { ...base };
    if (value) next[role] = value;
    else delete next[role];
    if (await saveRoles(next)) {
      const where = scope ? `for ${scope}` : "by default";
      say(`${role} ${where}: ${value === "none" ? "none" : value || (scope ? "same as Default" : "built-in")}`);
    }
  };

  const clearOverride = async () => {
    const key = scope;
    const before = { ...override(key) };
    if (!(await saveRoles({}, key))) return;
    toast.success(`${key} uses the default stack again`, {
      action: { label: "Undo", onClick: () => void saveRoles(before, key) },
    });
  };

  const openRole = open ? resolved.data?.roles.find((r) => r.role === open) : undefined;
  const failed = skillsQ.isError || stacksQ.isError || resolved.isError;
  const retry = () => {
    void skillsQ.refetch();
    void stacksQ.refetch();
    void resolved.refetch();
  };

  return (
    <section id="design-stack" ref={sectionRef} className="scroll-mt-28 space-y-3">
      <div>
        <h2 className="text-[22px] leading-[1.2] font-medium tracking-[-0.02em]">Design stack</h2>
        <p className="text-sm text-ink-muted">
          Which of your Claude Code skills does each job in <code className="font-mono text-xs">/pivot:design</code> and{" "}
          <code className="font-mono text-xs">/pivot:redesign</code>. One skill per role; a design session can still
          change it at the options checkpoint.
        </p>
      </div>

      {failed && (
        <p role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-secondary">
          <TriangleAlert className="size-3.5 text-warning" aria-hidden /> Couldn’t read the design stack.
          <Button variant="ghost" size="sm" className="[@media(pointer:coarse)]:h-11" onClick={retry}>
            Retry
          </Button>
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[14px] bg-surface px-5 py-3 text-[13px]">
        <span className="text-ink-secondary">
          {!skillsQ.data
            ? skillsQ.isError
              ? "Skills not read"
              : "Loading skills…"
            : syncedAt
              ? `${skills?.filter((s) => !s.missing).length ?? 0} skills · synced ${ago(syncedAt)}`
              : "No skills synced yet"}
        </span>
        <Button
          variant="secondary"
          size="sm"
          onClick={sync}
          disabled={syncing}
          className="bg-surface-raised [@media(pointer:coarse)]:h-11"
        >
          {syncing ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
          {syncing ? "Syncing…" : "Sync"}
        </Button>
        {unclassified > 0 && (
          <span className="flex items-center gap-1.5 text-ink-secondary">
            <TriangleAlert className="size-3.5 text-warning" aria-hidden /> {unclassified} unclassified
          </span>
        )}
        <span className="text-xs text-ink-muted">
          {unclassified > 0 ? "Label them below, or run " : "After installing skills, sync here or run "}
          <code className="font-mono text-xs">/pivot:skills</code> in Claude Code.
        </span>
        <p role="status" aria-live="polite" className="sr-only">
          {announce}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Stack for">
        {["", ...projects].map((p) => {
          const n = p ? Object.keys(override(p)).length : 0;
          const on = p === scope;
          return (
            <button
              key={p || "default"}
              type="button"
              aria-pressed={on}
              onClick={() => setScope(p)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors [@media(pointer:coarse)]:h-11",
                on
                  ? "bg-surface-raised text-ink ring-1 ring-divider ring-inset"
                  : "bg-surface text-ink-secondary hover:bg-surface-raised",
              )}
            >
              {p || "Default"}
              {n > 0 && (
                <span className="rounded-full bg-canvas px-1.5 text-xs text-ink-secondary">
                  <span className="sr-only">, overrides </span>
                  {n}
                </span>
              )}
            </button>
          );
        })}
        {scope && Object.keys(scopeRoles).length > 0 && (
          <Button variant="ghost" size="sm" className="ml-auto [@media(pointer:coarse)]:h-11" onClick={clearOverride}>
            Clear {scope}’s override
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {STACK_ROLES.map((role) => {
          const r = resolved.data?.roles.find((x) => x.role === role);
          const problem = r && roleProblem(r, skills, syncedAt);
          const on = open === role;
          return (
            <button
              key={role}
              type="button"
              aria-expanded={on}
              aria-controls={on ? listId : undefined}
              onClick={() => setOpen(on ? null : role)}
              className={cn(
                // five roles: the last card fills the row on a phone's two columns
                "flex min-h-28 flex-col gap-1 rounded-[14px] p-4 text-left transition-colors last:col-span-2 sm:last:col-span-1",
                on ? "bg-surface-raised ring-1 ring-accent-text ring-inset" : "bg-surface hover:bg-surface-raised",
              )}
            >
              <span className="text-xs text-ink-muted">
                {role} · {ROLE_PURPOSE[role]}
              </span>
              <span className="text-[16px] font-medium tracking-[-0.01em] [overflow-wrap:anywhere] text-ink">
                {!r ? "…" : (r.skill ?? "None")}
              </span>
              <span className="mt-auto flex items-center gap-1.5 text-xs text-ink-subtle">
                {problem && <TriangleAlert className="size-3 shrink-0 text-warning" aria-hidden />}
                {problem && <span className="text-ink-secondary">{problem} ·</span>}
                {r && sourceWords(r, scope)}
              </span>
            </button>
          );
        })}
      </div>

      {open && openRole && (
        <RoleList
          id={listId}
          role={open}
          scope={scope}
          current={scopeRoles[open] ?? ""}
          resolved={openRole}
          defaultSkill={stacks?.default.roles[open] ?? ""}
          skills={skills ?? []}
          problem={roleProblem(openRole, skills, syncedAt)}
          busy={saving > 0}
          onPick={(v) => pick(open, v)}
        />
      )}

      <SkillLabels skills={skills} />
    </section>
  );
}

function RoleList({
  id,
  role,
  scope,
  current,
  resolved,
  defaultSkill,
  skills,
  problem,
  busy,
  onPick,
}: {
  id: string;
  role: StackRole;
  scope: string;
  current: string;
  resolved: ResolvedRoleDTO;
  /** The default stack's choice for this role; "" when the built-in skill fills it. */
  defaultSkill: string;
  skills: DesignSkillDTO[];
  problem: string | null;
  /** A save is running: the radios stay usable (and focused), the list says it is busy. */
  busy: boolean;
  onPick: (value: string) => void;
}) {
  // the skills that can fill this role here: labelled for it, and a project's own skills only in that project
  const options = useMemo(() => {
    const byName = new Map<string, DesignSkillDTO>();
    for (const s of skills) {
      if (s.label !== role) continue;
      if (s.origin === "project" && s.project !== scope) continue;
      if (s.missing && s.name !== current) continue;
      const had = byName.get(s.name);
      if (!had || (s.origin === "project" && had.origin !== "project")) byName.set(s.name, s);
    }
    return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [skills, role, scope, current]);
  const known = current === "" || current === "none" || options.some((o) => o.name === current);
  const where = scope ? `for ${scope}` : "by default";
  const name = `stack-${role}`;
  const radio = (value: string, title: string, desc: string, chip?: string, warn?: string) => (
    <label
      key={value || "inherit"}
      className="grid cursor-pointer grid-cols-[18px_1fr_auto] items-start gap-3 border-t border-divider px-5 py-2.5 hover:bg-surface-raised/60"
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={current === value}
        onChange={() => onPick(value)}
        className="mt-1 size-4"
      />
      <span className="min-w-0">
        <span className="block text-[14px] text-ink">{title}</span>
        {desc && <span className="block text-xs text-ink-muted">{desc}</span>}
        {warn && (
          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-secondary">
            <TriangleAlert className="size-3 text-warning" aria-hidden /> {warn}
          </span>
        )}
      </span>
      {chip ? (
        <span className="rounded-full bg-surface-raised px-2 py-0.5 text-xs text-ink-secondary">{chip}</span>
      ) : (
        <span />
      )}
    </label>
  );
  return (
    <fieldset id={id} aria-busy={busy} className="rounded-[14px] bg-surface py-1.5">
      <legend className="sr-only">
        {role} {where}
      </legend>
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-2 pb-2" aria-hidden>
        <span className="text-[13px] font-medium text-ink-secondary">
          {role} {where}
        </span>
        <span className="text-xs text-ink-muted">Saved as soon as you pick</span>
      </div>
      {problem && (
        <p className="flex items-start gap-1.5 px-5 pb-2 text-xs text-ink-secondary">
          <TriangleAlert className="mt-0.5 size-3 shrink-0 text-warning" aria-hidden />
          {resolved.skill} is {problem === "Missing" ? "missing since the last sync" : "not installed"}. Claude skips{" "}
          {role} until it is installed again or you pick another; nothing stands in for it.
        </p>
      )}
      {scope
        ? radio(
            "",
            "Same as Default",
            defaultSkill === "none" ? "none" : defaultSkill || `${BUILT_IN_STACK[role]} (built-in)`,
          )
        : radio("", "Built-in", BUILT_IN_STACK[role])}
      {options.map((s) =>
        radio(
          s.name,
          s.name,
          s.description,
          s.origin === "project" ? `project · ${s.project}` : s.origin,
          s.missing ? "Missing since the last sync" : undefined,
        ),
      )}
      {!known && radio(current, current, "", undefined, "Not installed, or not labelled " + role)}
      {radio("none", "None", `Claude runs no ${role} specialist ${where}.`)}
      {options.length === 0 && (
        <p className="border-t border-divider px-5 py-2.5 text-xs text-ink-muted">
          No synced skill is labelled {role} yet. Sync, or label one below.
        </p>
      )}
    </fieldset>
  );
}

function SkillLabels({ skills }: { skills: DesignSkillDTO[] | undefined }) {
  const qc = useQueryClient();
  const filterRefs = useRef<Partial<Record<Filter, HTMLButtonElement | null>>>({});
  const counts = Object.fromEntries(FILTERS.map((f) => [f.id, skills?.filter(f.test).length ?? 0])) as Record<
    Filter,
    number
  >;
  const [filter, setFilter] = useState<Filter | null>(null);
  const active: Filter = filter ?? (counts.unclassified > 0 ? "unclassified" : "roles");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const test = FILTERS.find((f) => f.id === active)!.test;
  const rows = (skills ?? [])
    .filter((s) => test(s) && (!q || s.name.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => a.name.localeCompare(b.name));

  const label = async (s: DesignSkillDTO, value: string) => {
    // the row after this one, for when the new label takes it out of the filter
    const i = rows.findIndex((r) => r.id === s.id);
    const next = rows[i + 1] ?? rows[i - 1];
    try {
      await api(`/api/design/skills/${s.id}`, { method: "PATCH", json: { label: value } });
      toast.success(value === "auto" ? `${s.name}: back to PIVOT’s rules` : `${s.name} labelled ${value}`);
      await qc.invalidateQueries({ queryKey: keys.designSkills });
      void qc.invalidateQueries({ queryKey: ["design-stack"] });
      requestAnimationFrame(() => {
        const trigger = (id: string) => document.querySelector<HTMLElement>(`[data-skill-trigger="${id}"]`);
        if (trigger(s.id)) return; // still listed: focus stays on it
        const to = next && trigger(next.id);
        if (to) to.focus();
        else filterRefs.current[active]?.focus();
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the label");
    }
  };

  if (!skills?.length) return null;
  return (
    <div className="space-y-2 pt-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <h3 className="mr-2 text-[16px] font-medium">Skills</h3>
        {FILTERS.map((f) => (
          <button
            key={f.id}
            ref={(el) => {
              filterRefs.current[f.id] = el;
            }}
            type="button"
            aria-pressed={active === f.id}
            onClick={() => {
              setFilter(f.id);
              setShown(PAGE);
            }}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors [@media(pointer:coarse)]:h-11",
              active === f.id
                ? "bg-surface-raised text-ink ring-1 ring-divider ring-inset"
                : "bg-surface text-ink-secondary hover:bg-surface-raised",
            )}
          >
            {f.name} <span className="text-ink-muted">{counts[f.id]}</span>
          </button>
        ))}
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Filter by name"
          aria-label="Filter skills by name"
          className="h-8 w-full text-[13px] sm:ml-auto sm:w-52 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:text-base"
        />
      </div>
      <p className="text-xs text-ink-muted">
        A skill’s label decides which role it can fill. Labels you choose here are kept; Claude never changes them.
      </p>
      <div className="overflow-hidden rounded-[14px] bg-surface">
        <table className="w-full table-fixed text-[13px]">
          <thead>
            <tr className="text-left text-xs text-ink-muted">
              <th className="px-4 py-2.5 font-medium">Skill</th>
              <th className="hidden w-36 px-4 py-2.5 font-medium sm:table-cell">Where</th>
              <th className="w-44 px-4 py-2.5 font-medium">Label</th>
              <th className="hidden w-24 px-4 py-2.5 font-medium sm:table-cell">By</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((s) => (
              <tr key={s.id} className="border-t border-divider align-middle">
                <td className="px-4 py-2.5">
                  <span className="flex flex-wrap items-center gap-x-2 text-ink">
                    {s.name}
                    {s.missing && (
                      <span className="flex items-center gap-1 text-xs text-ink-secondary">
                        <TriangleAlert className="size-3 text-warning" aria-hidden /> Missing
                      </span>
                    )}
                    {s.stale && !s.missing && (
                      <span className="flex items-center gap-1 text-xs text-ink-secondary">
                        <RefreshCw className="size-3 text-warning" aria-hidden /> Changed since Claude labelled it
                      </span>
                    )}
                  </span>
                  {s.description && (
                    <span className="block truncate text-xs text-ink-muted" title={s.description}>
                      {s.description}
                    </span>
                  )}
                </td>
                <td className="hidden truncate px-4 py-2.5 whitespace-nowrap text-ink-secondary sm:table-cell">
                  {s.origin === "project" ? `project · ${s.project}` : s.origin}
                </td>
                <td className="px-4 py-2.5">
                  <Select value={s.label} onValueChange={(v) => v && v !== s.label && label(s, v)}>
                    <SelectTrigger
                      size="sm"
                      data-skill-trigger={s.id}
                      className="w-36 bg-surface-raised [@media(pointer:coarse)]:h-11"
                      aria-label={`Label for ${s.name}`}
                    >
                      <SelectValue>{LABEL_NAMES[s.label]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(LABEL_NAMES) as SkillLabel[]).map((l) => (
                        <SelectItem key={l} value={l}>
                          {LABEL_NAMES[l]}
                        </SelectItem>
                      ))}
                      {s.labelSource === "owner" && <SelectItem value="auto">Back to PIVOT’s rules</SelectItem>}
                    </SelectContent>
                  </Select>
                </td>
                <td className="hidden px-4 py-2.5 text-xs whitespace-nowrap text-ink-subtle sm:table-cell">
                  {BY[s.labelSource]}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr className="border-t border-divider">
                <td colSpan={4} className="px-4 py-3 text-xs text-ink-muted">
                  {q ? "No skill matches." : "None here."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {rows.length > shown && (
          <div className="border-t border-divider px-4 py-2.5">
            <Button
              variant="ghost"
              size="sm"
              className="[@media(pointer:coarse)]:h-11"
              onClick={() => setShown((n) => n + PAGE)}
            >
              Show {Math.min(PAGE, rows.length - shown)} more of {rows.length - shown}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

const FROM_WORDS: Record<ResolvedRoleDTO["from"], string> = {
  session: "this session",
  project: "project",
  default: "default",
  "built-in": "built-in",
};

/**
 * The design session page's Summary line: the skill each role uses in this session and where it comes from (the
 * session's own choice at the options checkpoint, its project, the default or built-in). Read-only; the link edits the
 * project's stack in Settings.
 */
export function SessionStackRows({
  sessionId,
  project,
  userWords,
  open,
}: {
  sessionId: string;
  project: string;
  userWords?: string;
  open: boolean;
}) {
  const { data, isError } = useResolvedStack("", sessionId, open);
  const skills = useDesignSkills(open);
  const syncedAt = data?.syncedAt ?? null;
  return (
    <>
      <dt className="text-ink-muted">Stack</dt>
      <dd className="text-ink-secondary">
        {isError ? (
          <span className="text-ink-muted">Couldn’t read the stack.</span>
        ) : !data ? (
          <span className="text-ink-muted">Loading…</span>
        ) : (
          <>
            <ul>
              {data.roles.map((r) => {
                const problem = roleProblem(r, skills.data?.skills, syncedAt);
                return (
                  <li key={r.role} className="[overflow-wrap:anywhere]">
                    <span className="text-ink-muted">{r.role}</span>{" "}
                    <span className="text-ink">{r.skill ?? "none"}</span>{" "}
                    <span className="text-ink-subtle">· {FROM_WORDS[r.from]}</span>
                    {problem && (
                      <span className="ml-1.5 inline-flex items-center gap-1 text-ink-secondary">
                        <TriangleAlert className="size-3 text-warning" aria-hidden /> {problem.toLowerCase()}, skipped
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            {userWords && (
              <p className="mt-0.5 text-ink-subtle">
                Chosen for this session: <q>{userWords}</q>
              </p>
            )}
            <a
              href={project ? `/settings?stack=${encodeURIComponent(project)}#design-stack` : "/settings#design-stack"}
              className="mt-0.5 inline-block text-accent-text hover:underline"
            >
              {project ? `Edit ${project}’s stack` : "Edit the default stack"}
            </a>
          </>
        )}
      </dd>
    </>
  );
}
