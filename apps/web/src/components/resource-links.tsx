"use client";

import Link from "next/link";
import { Check, Link2, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { LINK_KINDS, LINK_LABELS, type LinkKind, type ResourceLinkDTO } from "@pivot/core/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, useResources } from "@/lib/api";
import { cn } from "@/lib/utils";

/** Kinds you can add by hand; "same page" is made by PIVOT when two saves share a URL. */
const MANUAL_KINDS = LINK_KINDS.filter((k) => k !== "same_source_page");

/**
 * Links to other references: the page a section belongs to, other saves of the same page, related ones, variants and
 * newer versions. Suggestions (not confirmed) can be accepted or removed.
 */
/**
 * `nested`: shown inside a surface panel, so its rows step up to surface-raised. `bare`: inside the detail page's
 * inspector row, which already says "Links": no heading of its own, and "+ Link" after the list.
 */
export function ResourceLinks({
  resourceId,
  nested = false,
  bare = false,
}: {
  resourceId: string;
  nested?: boolean;
  bare?: boolean;
}) {
  const qc = useQueryClient();
  const key = ["links", resourceId];
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => api<{ links: ResourceLinkDTO[] }>(`/api/resources/${resourceId}/links`),
  });
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<LinkKind>("related_to");
  const [q, setQ] = useState("");
  const { data: results = [], isFetched } = useResources({ q, limit: 6 }, { enabled: adding && q.trim().length > 1 });
  const links = data?.links ?? [];
  const matches = results.filter((r) => r.id !== resourceId);
  const searchRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLUListElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  // Opening the form puts the caret in the search, where the next keystroke belongs.
  useEffect(() => {
    if (adding) searchRef.current?.focus();
  }, [adding]);

  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const run = async (fn: () => Promise<unknown>, message: string) => {
    try {
      await fn();
      await refresh();
      toast.success(message);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    }
  };

  const link = (r: { id: string; title: string }) =>
    run(
      () => api(`/api/resources/${resourceId}/links`, { method: "POST", json: { toId: r.id, kind } }),
      `Linked: ${LINK_LABELS[kind].out.toLowerCase()} ${r.title}`,
    ).then(() => {
      setAdding(false);
      setQ("");
      toggleRef.current?.focus();
    });
  const close = () => {
    setAdding(false);
    setQ("");
    toggleRef.current?.focus();
  };
  // ↑/↓ move between the results, Enter in the search links the first one, Esc closes the form.
  const onKeys = (e: React.KeyboardEvent) => {
    const buttons = [...(resultsRef.current?.querySelectorAll("button") ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown" && buttons.length) {
      e.preventDefault();
      buttons[Math.min(at + 1, buttons.length - 1)].focus();
    } else if (e.key === "ArrowUp" && at >= 0) {
      e.preventDefault();
      (at === 0 ? searchRef.current : buttons[at - 1])?.focus();
    } else if (e.key === "Enter" && e.target === searchRef.current && matches[0]) {
      e.preventDefault();
      void link(matches[0]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  };

  const addButton = (
    <Button
      ref={toggleRef}
      size="xs"
      variant="ghost"
      className={bare ? "-ml-2.5 text-ink-muted max-sm:h-11" : "ml-auto"}
      onClick={() => setAdding((a) => !a)}
      aria-expanded={adding}
    >
      <Plus /> Link
    </Button>
  );

  return (
    <section className="space-y-2" aria-label="Links">
      {!bare && (
        <div className="flex items-center gap-2">
          <h2 className="text-xs text-ink-subtle">Links</h2>
          {addButton}
        </div>
      )}
      {links.length === 0 && !adding && <p className="text-xs text-ink-subtle">No links yet.</p>}
      <ul className="space-y-1.5">
        {links.map((l) => (
          <li
            key={l.id}
            className={cn(
              "flex items-center gap-2 rounded-[10px] px-3 py-2 text-xs",
              nested ? "bg-surface-raised" : "bg-surface",
            )}
          >
            <Link2 className="size-3.5 shrink-0 text-ink-subtle" aria-hidden />
            <span className="shrink-0 text-ink-muted">{LINK_LABELS[l.kind][l.direction]}</span>
            <Link href={`/r/${l.other.id}`} className="min-w-0 flex-1 truncate text-ink hover:underline">
              {l.other.title}
            </Link>
            {!l.confirmed && (
              <>
                <span className="text-ink-subtle">suggested</span>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={`Accept the link to ${l.other.title}`}
                  onClick={() => run(() => api(`/api/links/${l.id}`, { method: "PATCH" }), "Link accepted")}
                >
                  <Check />
                </Button>
              </>
            )}
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={`Remove the link to ${l.other.title}`}
              className="hover:text-danger"
              onClick={() => run(() => api(`/api/links/${l.id}`, { method: "DELETE" }), "Link removed")}
            >
              <X />
            </Button>
          </li>
        ))}
      </ul>
      {adding && (
        <div className={cn("space-y-2 rounded-[14px] p-3", nested ? "bg-surface-raised" : "bg-surface")}>
          <Select value={kind} onValueChange={(v) => setKind(v as LinkKind)}>
            <SelectTrigger size="sm" className="w-full" aria-label="Kind of link">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MANUAL_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {LINK_LABELS[k].out}…
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div onKeyDown={onKeys} className="space-y-2">
            <Input
              ref={searchRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Find a reference"
              aria-label="Find a reference to link"
              className="h-8 text-xs"
            />
            <ul ref={resultsRef} className="space-y-1" aria-label="References to link">
              {matches.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className="w-full truncate rounded-[10px] px-2 py-1.5 text-left text-xs outline-none hover:bg-surface-raised focus-visible:bg-surface-raised focus-visible:ring-1 focus-visible:ring-accent-text"
                    onClick={() => void link(r)}
                  >
                    {r.title}
                  </button>
                </li>
              ))}
            </ul>
            {q.trim().length > 1 && isFetched && !matches.length && (
              <p className="px-2 text-xs text-ink-subtle">No reference matches “{q.trim()}”.</p>
            )}
          </div>
        </div>
      )}
      {bare && addButton}
    </section>
  );
}
