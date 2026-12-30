"use client";

import { useMemo, useState, type ReactNode } from "react";
import { TAG_KIND_LABELS, type CollectionDTO, type ResourceDTO, type TagDTO, type TagKind } from "@pivot/core/types";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useTags } from "@/lib/api";
import { cn } from "@/lib/utils";

const VISIBLE = 12;
// in the order people narrow by; plain tags last
const KIND_ORDER: TagKind[] = ["pageType", "visualStyle", "domain", "uiPattern", "technology", "tag"];

/** A value to narrow by, pressed or not. */
export const chip =
  "inline-flex h-8 items-center gap-1.5 rounded-full satin edge-light bg-surface px-3 text-[14px] text-ink-secondary transition-colors duration-(--t-fast) outline-none hover:bg-selected hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid aria-pressed:bg-inverse aria-pressed:font-medium aria-pressed:text-on-inverse disabled:bg-transparent disabled:text-ink-subtle max-sm:h-11 [@media(pointer:coarse)]:h-11";

interface Option {
  id: string;
  name: string;
  count: number;
}

function Values({
  options,
  picked,
  onToggle,
}: {
  options: Option[];
  picked: (id: string) => boolean;
  onToggle: (id: string) => void;
}) {
  // picked values always show, even past the first twelve
  const shown = options.filter((o, i) => i < VISIBLE || picked(o.id));
  const rest = options.filter((o) => !shown.includes(o));
  return (
    <>
      {shown.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={picked(o.id)}
          disabled={!o.count && !picked(o.id)}
          onClick={() => onToggle(o.id)}
          className={chip}
        >
          {o.name}
          <span className="text-[13px] tabular-nums opacity-75">{o.count}</span>
        </button>
      ))}
      {rest.length > 0 && (
        <Popover>
          <PopoverTrigger className={cn(chip, "aria-expanded:bg-selected")}>{rest.length} more</PopoverTrigger>
          <PopoverContent align="start" className="w-72 p-0">
            <Command>
              <CommandInput placeholder="Find one…" />
              <CommandList>
                <CommandEmpty>Nothing matches.</CommandEmpty>
                {rest.map((o) => (
                  <CommandItem key={o.id} value={`${o.name} ${o.id}`} onSelect={() => onToggle(o.id)}>
                    <span className="truncate">{o.name}</span>
                    <span className="ml-auto text-[13px] text-ink-muted tabular-nums">{o.count}</span>
                  </CommandItem>
                ))}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      )}
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="grid gap-x-3 sm:grid-cols-[104px_minmax(0,1fr)]">
      <p aria-hidden className="text-[14px] leading-8 text-ink-muted">
        {label}
      </p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

/** Tags used by these resources, the most used first. */
function rank(items: ResourceDTO[]) {
  const counts = new Map<string, { tag: TagDTO; count: number }>();
  for (const r of items)
    for (const t of r.tags) counts.set(t.id, { tag: t, count: (counts.get(t.id)?.count ?? 0) + 1 });
  return [...counts.values()].sort((a, b) => b.count - a.count || a.tag.name.localeCompare(b.tag.name));
}

/**
 * The Tags panel over the wall: collections, then each kind of tag as a row of values with what is left of each in the
 * list now. Values combine (all of them must hold); one collection at a time.
 */
export function TagsPanel({
  id,
  items,
  total,
  selected,
  onToggle,
  collections,
  collection,
  onCollection,
  onClear,
}: {
  id: string;
  items: ResourceDTO[] | undefined;
  /** How many there are without filters, when known. */
  total: number | undefined;
  selected: string[];
  onToggle: (tagId: string) => void;
  /** Left out where the page is one collection already. */
  collections?: CollectionDTO[];
  collection: string;
  onCollection: (id: string) => void;
  onClear: () => void;
}) {
  const { data: allTags = [] } = useTags();
  const filtered = selected.length > 0 || !!collection;
  // The order and the values come from the unfiltered list, so nothing moves under the pointer while narrowing.
  const [baseline, setBaseline] = useState<{ from: ResourceDTO[]; tags: TagDTO[]; total: number } | null>(null);
  if (!filtered && items && baseline?.from !== items)
    setBaseline({ from: items, tags: rank(items).map((x) => x.tag), total: items.length });

  const groups = useMemo(() => {
    const now = new Map(rank(items ?? []).map((x) => [x.tag.id, x]));
    const tags = new Map((baseline?.tags ?? []).map((t) => [t.id, t]));
    for (const x of now.values()) if (!tags.has(x.tag.id)) tags.set(x.tag.id, x.tag);
    // a picked value may have nothing listed any more: keep it, so it can be unpicked
    for (const t of allTags) if (selected.includes(t.id) && !tags.has(t.id)) tags.set(t.id, t);
    const list = [...tags.values()].map((t) => ({ ...t, count: now.get(t.id)?.count ?? 0 }));
    return KIND_ORDER.map((kind) => ({ kind, list: list.filter((t) => t.kind === kind) })).filter((g) => g.list.length);
  }, [items, selected, allTags, baseline]);

  const all = baseline?.total ?? total;
  return (
    <div id={id} role="group" aria-label="Filter by tag" className="grid gap-2.5 pt-0.5 pb-6">
      {collections && collections.length > 0 && (
        <Row label="Collections">
          <Values
            options={collections.map((c) => ({
              id: c.id,
              name: c.name,
              count: items?.filter((r) => r.collectionIds?.includes(c.id)).length ?? 0,
            }))}
            picked={(cid) => cid === collection}
            onToggle={(cid) => onCollection(cid === collection ? "" : cid)}
          />
        </Row>
      )}
      {groups.map(({ kind, list }) => (
        <Row key={kind} label={TAG_KIND_LABELS[kind]}>
          <Values options={list} picked={(t) => selected.includes(t)} onToggle={onToggle} />
        </Row>
      ))}
      {!groups.length && !collections?.length && (
        <p className="text-[14px] text-ink-muted">Nothing here has tags yet. Add them on an item&rsquo;s page.</p>
      )}
      {filtered && items && (
        <Row label="Shown">
          <span className="flex min-h-8 items-center gap-2 text-[14px] text-ink">
            {all === undefined ? items.length : `${items.length} of ${Math.max(all, items.length)}`}
            <Button variant="ghost" size="sm" onClick={onClear}>
              Clear filters
            </Button>
          </span>
        </Row>
      )}
    </div>
  );
}
