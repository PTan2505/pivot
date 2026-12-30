"use client";

import { ArrowLeft, LayoutGrid, List, Tag, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import {
  visibleTypes,
  SOURCE_CATEGORIES,
  TYPE_DEFS,
  type ResourceDTO,
  type ResourceType,
  type Section,
} from "@pivot/core/types";
import { ExternalResults, ScopeSwitch } from "@/components/external-search";
import { useFilterFlip, usePush, useViewMorph } from "@/components/library-motion";
import { LibraryTabs } from "@/components/library-tabs";
import { CARDS, FRAME, hostOf, ResourceCard, ResourceRow, TILE } from "@/components/resource-card";
import { SelectionBar } from "@/components/selection-bar";
import { SkillPackGroups } from "@/components/skill-pack-groups";
import { SkillSyncPanel } from "@/components/skill-sync-panel";
import { categoryOf, SourceGroups, SourceToolbar } from "@/components/source-groups";
import { Suggestions } from "@/components/suggestions";
import { chip, TagsPanel } from "@/components/tags-panel";
import { TypeIcon } from "@/components/type-icon";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { sectionHref, useLibraryParams } from "@/hooks/use-library-params";
import { useCollections, useResource, useResources, useShowOther, useTags } from "@/lib/api";
import { rememberList } from "@/lib/last-list";
import { cn } from "@/lib/utils";

/** The page's side margins, shared by the bar, the rows under it and the wall. */
const GUTTER = "px-4 md:px-5 lg:px-7";

const SHORT_LABEL: Partial<Record<ResourceType, string>> = {
  media: "Images",
  icon: "Icons",
  typography: "Palettes",
  prompt: "Prompts",
  snippet: "Snippets",
  rule: "Rules",
  checklist: "Checklists",
  mcp: "MCP",
};

/** Narrows a collection or the trash to one type. */
function TypeSelect({
  types,
  value,
  onChange,
}: {
  types: readonly ResourceType[];
  value: ResourceType | undefined;
  onChange: (type: ResourceType | undefined) => void;
}) {
  return (
    <Select value={value ?? "all"} onValueChange={(v) => onChange(v === "all" ? undefined : (v as ResourceType))}>
      <SelectTrigger className="w-[180px]" aria-label="Type">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All types</SelectItem>
        {types.map((t) => (
          <SelectItem key={t} value={t}>
            <TypeIcon type={t} className="size-3.5 text-ink-subtle" />
            {SHORT_LABEL[t] ?? TYPE_DEFS[t].plural}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** A filter that is on, with a button that takes it off. */
function FilterChip({ label, clearLabel, onClear }: { label: ReactNode; clearLabel: string; onClear: () => void }) {
  return (
    <span className="inline-flex h-9 max-w-full items-center rounded-full bg-surface-raised pl-3.5 text-[14px] font-medium text-ink max-lg:h-11">
      <span className="truncate">{label}</span>
      <button
        type="button"
        onClick={onClear}
        aria-label={clearLabel}
        className="grid h-full w-9 shrink-0 place-items-center rounded-full text-ink-secondary transition-colors duration-(--t-fast) hover:bg-selected hover:text-ink [&_svg]:size-4"
      >
        <X aria-hidden />
      </button>
    </span>
  );
}

/** Shown while the list is narrowed to what was saved from one source. */
function ViaChip({ sourceId, onClear }: { sourceId: string; onClear: () => void }) {
  const { data: source } = useResource(sourceId);
  return (
    <FilterChip
      label={`From ${source?.title ?? "source"}`}
      clearLabel="Show everything, not just this source"
      onClear={onClear}
    />
  );
}

/** Knowledge: its types as values under the tabs. */
function TypeChips({ section, type }: { section: Section; type: ResourceType | undefined }) {
  const on = "bg-inverse font-medium text-on-inverse hover:bg-inverse hover:text-on-inverse";
  return (
    <nav aria-label={`${section.label} types`} className="flex flex-wrap gap-1.5 pb-6">
      <Link href={sectionHref(section)} aria-current={type ? undefined : "page"} className={cn(chip, !type && on)}>
        All
      </Link>
      {section.types.map((t) => (
        <Link
          key={t}
          href={`/?type=${t}`}
          aria-current={type === t ? "page" : undefined}
          className={cn(chip, type === t && on)}
        >
          {TYPE_DEFS[t].plural}
        </Link>
      ))}
    </nav>
  );
}

export function LibraryView({
  collectionId,
  title,
  subtitle,
  actions,
  mode = "library",
  emptyState,
}: {
  collectionId?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  mode?: "library" | "trash";
  emptyState?: ReactNode;
}) {
  const params = useLibraryParams();
  const [selected, setSelected] = useState<string[]>([]);
  const lastClicked = useRef<string | null>(null);
  const { set } = params;
  // Sections only apply to the library itself; collections and the trash cover every type.
  const library = mode === "library" && !collectionId;
  // collections and the trash list every type; their type filter offers what's shown
  const showOther = useShowOther();
  const typeChoices = library ? params.section.types : visibleTypes(showOther);
  // Hybrid search: with a query in the library, look in it, outside it, or both.
  const searching = library && !!params.q.trim();
  const scope = searching ? params.scope : "library";

  const {
    data: listed,
    isLoading,
    error,
  } = useResources({
    q: params.q,
    type: params.type,
    // "Saved from this source" counts every type, so the list it opens doesn't stop at the section's types.
    types: library && !params.type && !params.via && !params.review && !params.url ? params.section.types : undefined,
    tags: params.tags,
    via: params.via || undefined,
    review: params.review || undefined,
    url: params.url || undefined,
    sort: params.sort,
    collection: collectionId ?? (params.collection || undefined),
    trash: mode === "trash",
  });
  const { data: allCollections = [] } = useCollections();
  const collectionName = allCollections.find((c) => c.id === params.collection)?.name;

  // One source category: narrow here, the list of sources is small.
  const items = useMemo(
    () => (params.category ? listed?.filter((r) => categoryOf(r) === params.category) : listed),
    [listed, params.category],
  );

  // Escape clears the selection, ⌘A selects everything shown.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
      if (typing) return;
      if (e.key === "Escape") setSelected([]);
      if ((e.metaKey || e.ctrlKey) && e.key === "a" && items?.length) {
        e.preventDefault();
        setSelected(items.map((i) => i.id));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items]);

  // Drop selections that disappear from the list (deleted, filtered out).
  const visibleIds = useMemo(() => new Set(items?.map((i) => i.id)), [items]);
  const selection = selected.filter((id) => visibleIds.has(id));

  const toggle = (id: string) => (e: MouseEvent) => {
    if (e.shiftKey && lastClicked.current && items) {
      const ids = items.map((i) => i.id);
      const [a, b] = [ids.indexOf(lastClicked.current), ids.indexOf(id)].sort((x, y) => x - y);
      if (a >= 0) {
        setSelected((s) => [...new Set([...s, ...ids.slice(a, b + 1)])]);
        return;
      }
    }
    lastClicked.current = id;
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };

  const category = SOURCE_CATEGORIES.find((c) => c.value === params.category);
  const { data: viaSource } = useResource(library && !params.type ? params.via : "");
  const heading =
    title ??
    (params.review ? "Inbox" : undefined) ??
    category?.label ??
    viaSource?.title ??
    (params.type && params.section.types.length > 1 ? TYPE_DEFS[params.type].plural : params.section.label);
  const filtered = !!(params.q || params.tags.length || params.via || params.collection || params.url);
  // Search, tags, source, collection and page; the type, section, category and Inbox are where you are, not filters.
  const clearFilters = () => set({ q: "", tags: [], via: "", collection: "", url: "", scope: "all" });
  const exportName = typeof heading === "string" ? heading : "ui-context";
  const countLabel = items
    ? `${items.length} ${mode === "trash" ? "in trash" : items.length === 1 ? "item" : "items"}${params.q ? ` matching “${params.q}”` : ""}`
    : undefined;

  const { data: allTags = [] } = useTags();
  const { grid: gridRef, capture: captureFlip } = useFilterFlip(items);
  const { list: listRef, morph: morphView } = useViewMorph(params.view);
  const [tagsOpen, setTagsOpen] = useState(false);
  const { wall: wallRef, capture: capturePush } = usePush(tagsOpen);
  const toggleTags = () => {
    capturePush();
    setTagsOpen((o) => !o);
  };

  // M4: a filter or an order closes the wall up; the tests say which cards will stay
  const keepIf = (test: (r: ResourceDTO) => boolean) => {
    const byId = new Map(items?.map((r) => [r.id, r]));
    captureFlip((id) => !!byId.get(id) && test(byId.get(id)!));
  };
  const toggleTag = (id: string) => {
    const next = params.tags.includes(id) ? params.tags.filter((x) => x !== id) : [...params.tags, id];
    keepIf((r) => next.every((t) => r.tags.some((x) => x.id === t)));
    set({ tags: next });
  };
  const setCollection = (id: string) => {
    keepIf((r) => !id || !!r.collectionIds?.includes(id));
    set({ collection: id });
  };
  const changeSort = (sort: string) => {
    captureFlip();
    set({ sort: sort as typeof params.sort });
  };
  const changeView = (v: string) => {
    if (v === "grid" || v === "list") morphView(() => set({ view: v }));
  };

  // an item's page leads back here, and steps through this list
  const plainLibrary = library && params.section.id === "library" && !params.type && !params.review;
  const listLabel = plainLibrary
    ? "Library"
    : typeof heading === "string"
      ? heading
      : (allCollections.find((c) => c.id === collectionId)?.name ?? "Library");
  useEffect(() => {
    if (items)
      rememberList({
        href: `${window.location.pathname}${window.location.search}`,
        label: listLabel,
        ids: items.map((r) => r.id),
      });
  }, [items, listLabel]);

  const picked = params.tags.length + (params.collection && !collectionId ? 1 : 0);
  const chips = (
    <>
      {params.q && (
        <FilterChip
          label={`“${params.q}”`}
          clearLabel="Clear the search"
          onClear={() => set({ q: "", scope: "all" })}
        />
      )}
      {params.tags.map((id) => {
        const name = allTags.find((x) => x.id === id)?.name ?? "Tag";
        return <FilterChip key={id} label={name} clearLabel={`Remove filter ${name}`} onClear={() => toggleTag(id)} />;
      })}
      {params.collection && !collectionId && (
        <FilterChip
          label={collectionName ?? "Collection"}
          clearLabel="Show every collection"
          onClear={() => setCollection("")}
        />
      )}
      {params.via && <ViaChip sourceId={params.via} onClear={() => set({ via: "" })} />}
      {params.url && (
        <FilterChip
          label={`Saved from ${hostOf(params.url) ?? "this page"}`}
          clearLabel="Show every page"
          onClear={() => set({ url: "" })}
        />
      )}
      {searching && <ScopeSwitch value={params.scope} onChange={(next) => set({ scope: next })} />}
    </>
  );
  const controls = (
    <>
      <Select value={params.sort} onValueChange={changeSort}>
        <SelectTrigger
          className="border-0 bg-transparent px-3 hover:bg-surface-raised max-lg:h-11 dark:bg-transparent"
          aria-label="Order"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="end">
          <SelectItem value="updated">Recently edited</SelectItem>
          <SelectItem value="created">Newest first</SelectItem>
          <SelectItem value="oldest">Oldest first</SelectItem>
          <SelectItem value="title">Title A–Z</SelectItem>
        </SelectContent>
      </Select>
      <Button
        variant="secondary"
        aria-expanded={tagsOpen}
        aria-controls="tags-panel"
        onClick={toggleTags}
        className="max-lg:h-11"
      >
        <Tag aria-hidden /> Tags
        {picked > 0 && <span className="text-[13px] text-ink-muted tabular-nums">{picked}</span>}
      </Button>
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={0.5}
        value={params.view}
        onValueChange={changeView}
        aria-label="Layout"
      >
        <ToggleGroupItem value="grid" aria-label="Grid view">
          <LayoutGrid />
        </ToggleGroupItem>
        <ToggleGroupItem value="list" aria-label="List view">
          <List />
        </ToggleGroupItem>
      </ToggleGroup>
    </>
  );
  // My designs and Sources are short lists with an order of their own: no order, tags or layout there
  const plain = library && (params.section.id === "my-designs" || params.section.id === "sources");
  // the plain library's name is its lit tab; other pages say theirs
  const quietTitle = library && !params.review;
  const title1 = (
    <h1
      tabIndex={-1}
      className={cn(
        quietTitle ? "sr-only" : "min-w-0 text-[24px] leading-8 font-medium tracking-[-0.025em] text-ink",
        "outline-none",
      )}
    >
      {heading}
    </h1>
  );

  return (
    <div className="flex min-h-full flex-col">
      {library ? (
        <div
          className={cn(
            GUTTER,
            "flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-3 pb-[18px]",
            plain && !filtered && "max-lg:hidden",
          )}
        >
          <LibraryTabs section={params.section} type={params.type} />
          <div className="ml-auto flex max-w-full flex-wrap items-center gap-2 max-lg:ml-0">
            {chips}
            {!plain && controls}
          </div>
        </div>
      ) : null}
      {quietTitle ? (
        title1
      ) : (
        <header className={cn(GUTTER, "flex flex-wrap items-end gap-x-4 gap-y-3 pt-3 pb-5")}>
          <div className="min-w-0">
            {collectionId && (
              <Link
                href="/"
                className="mb-1 inline-flex min-h-9 items-center gap-2 rounded-full pr-2 text-[14px] text-ink-muted transition-colors duration-(--t-fast) outline-none hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid max-lg:min-h-11"
              >
                <ArrowLeft className="size-4 shrink-0" aria-hidden /> Library
              </Link>
            )}
            <div className="flex min-w-0 items-baseline gap-3">
              {title1}
              {items && scope !== "external" && (
                <span className="text-[15px] text-ink-muted tabular-nums">
                  <span className="sr-only">{countLabel}</span>
                  <span aria-hidden>{items.length}</span>
                </span>
              )}
            </div>
            {subtitle && <p className="mt-1.5 text-[15px] text-ink-muted">{subtitle}</p>}
            {params.review && (
              <p className="mt-1.5 max-w-[65ch] text-[15px] text-ink-muted">
                Quick saves waiting to be organised. They are searchable already; select some and mark them reviewed.
              </p>
            )}
          </div>
          {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      {!library && (
        <div className={cn(GUTTER, "flex flex-wrap items-center gap-2 pb-[18px]")}>
          {typeChoices.length > 1 && (
            <TypeSelect types={typeChoices} value={params.type} onChange={(type) => set({ type })} />
          )}
          {chips}
          <div className="flex items-center gap-2 sm:ml-auto">{controls}</div>
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {countLabel}
      </p>

      <div className={cn(GUTTER, "flex-1 pb-20")}>
        {library && params.section.id === "knowledge" && <TypeChips section={params.section} type={params.type} />}
        {tagsOpen && !plain && (
          <div className="motion-safe:animate-in motion-safe:duration-(--t-slow) motion-safe:fade-in">
            <TagsPanel
              id="tags-panel"
              items={items}
              total={undefined}
              selected={params.tags}
              onToggle={toggleTag}
              collections={collectionId ? undefined : allCollections}
              collection={collectionId ? "" : params.collection}
              onCollection={setCollection}
              onClear={() => {
                captureFlip();
                clearFilters();
              }}
            />
          </div>
        )}
        <div ref={wallRef} className="min-w-0 space-y-6">
          {scope === "external" ? (
            <ExternalResults query={params.q} />
          ) : (
            <>
              {params.review && <Suggestions />}
              {params.type === "skill" && library && <SkillSyncPanel />}
              {params.type === "source" && library && <SourceToolbar />}

              {error && (
                <div role="alert" className="edge-light rounded-2xl plate p-4 text-[15px] text-danger">
                  Could not load the library: {error.message}
                </div>
              )}

              {/* the cards are h3s: one h2 between them and the page's title when the list has no groups of its own */}
              {!!items?.length && !(library && (params.type === "source" || params.type === "skill")) && (
                <h2 className="sr-only">Items</h2>
              )}
              <div ref={listRef}>
                {isLoading ? (
                  <div className={CARDS}>
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div key={i} className={TILE}>
                        <Skeleton className={FRAME} />
                        <Skeleton className="mx-1.5 my-1.5 h-4 w-2/5 rounded-full" />
                      </div>
                    ))}
                  </div>
                ) : items?.length === 0 ? (
                  <div
                    className={cn(
                      "grid place-items-center text-center",
                      scope === "all" && searching ? "py-10" : "py-24",
                    )}
                  >
                    {filtered ? (
                      <div className="flex max-w-sm flex-col items-center gap-3">
                        <div className="space-y-1">
                          <p className="text-[18px] font-medium">
                            {params.q ? `Nothing matches “${params.q}”` : "Nothing matches these filters"}
                          </p>
                          <p className="text-[15px] text-ink-muted">
                            {params.q && (params.tags.length || params.via)
                              ? "The search and the filters apply together. Try fewer filters or a different search."
                              : "Try fewer filters or a different search."}
                          </p>
                        </div>
                        <Button variant="secondary" onClick={clearFilters}>
                          <X aria-hidden /> Clear filters
                        </Button>
                        {searching && scope === "library" && (
                          <Button variant="ghost" onClick={() => set({ scope: "external" })}>
                            Search outside your library
                          </Button>
                        )}
                      </div>
                    ) : (
                      (emptyState ?? (
                        <div className="max-w-sm space-y-1">
                          <p className="text-[18px] font-medium">
                            {typeof heading === "string" && library ? `Nothing in ${heading} yet` : "Nothing here yet"}
                          </p>
                          <p className="text-[15px] text-ink-muted">
                            Paste a URL or an image anywhere with <Kbd>⌘V</Kbd>, drop files on the window, or press Add.
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                ) : params.type === "source" && library && items ? (
                  <SourceGroups items={items} view={params.view} selection={selection} toggle={toggle} />
                ) : params.type === "skill" && library && items ? (
                  <SkillPackGroups items={items} view={params.view} selection={selection} toggle={toggle} />
                ) : params.view === "grid" ? (
                  <div ref={gridRef} className={cn(CARDS, "data-flipping:pointer-events-none")}>
                    {items?.map((r) => (
                      // the cell is what Flip moves; the card and its screenshot inside are never transformed
                      <div key={r.id} data-flip-id={r.id} className="min-w-0">
                        <ResourceCard
                          resource={r}
                          selected={selection.includes(r.id)}
                          selecting={selection.length > 0}
                          onToggle={toggle(r.id)}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div ref={gridRef} className="-mx-3 flex flex-col gap-1 data-flipping:pointer-events-none">
                    {items?.map((r) => (
                      <div key={r.id} data-flip-id={r.id}>
                        <ResourceRow
                          resource={r}
                          selected={selection.includes(r.id)}
                          selecting={selection.length > 0}
                          onToggle={toggle(r.id)}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {scope === "all" && searching && (
                <div className="pt-10">
                  <ExternalResults query={params.q} compact />
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <SelectionBar
        ids={selection}
        onClear={() => setSelected([])}
        mode={mode}
        collectionId={collectionId ?? (params.collection || undefined)}
        exportName={exportName}
        inbox={!!params.review}
      />
    </div>
  );
}
