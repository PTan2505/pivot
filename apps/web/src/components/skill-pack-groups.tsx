"use client";

import { ChevronDown, ExternalLink, Globe } from "lucide-react";
import { useState, type MouseEvent } from "react";
import type { ResourceDTO, SkillPackDTO } from "@pivot/core/types";
import { ResourceCard, ResourceRow, CARDS } from "@/components/resource-card";
import { chip } from "@/components/tags-panel";
import { useSkillPacks } from "@/lib/api";
import { cn } from "@/lib/utils";

const packOf = (r: ResourceDTO) => {
  const m = r.meta as { packOverride?: string; packId?: string };
  return m.packOverride || m.packId || "local";
};

const sectionId = (packId: string) => `pack-${packId.replace(/[^a-z0-9]+/gi, "-")}`;

const KIND_LABEL: Record<SkillPackDTO["kind"], string> = {
  repo: "GitHub",
  plugin: "Plugin",
  author: "Author",
  local: "Local",
};

/** Skills grouped by where they come from: a GitHub repo, a Claude Code plugin, or an author. */
export function SkillPackGroups({
  items,
  view,
  selection,
  toggle,
}: {
  items: ResourceDTO[];
  view: "grid" | "list";
  selection: string[];
  toggle: (id: string) => (e: MouseEvent) => void;
}) {
  const { data: packs = [] } = useSkillPacks();
  const [collapsed, setCollapsed] = useState<string[]>([]);

  const byPack = new Map<string, ResourceDTO[]>();
  for (const r of items) byPack.set(packOf(r), [...(byPack.get(packOf(r)) ?? []), r]);
  const ordered = [
    ...packs.filter((p) => byPack.has(p.id)),
    ...[...byPack.keys()]
      .filter((id) => !packs.some((p) => p.id === id))
      .map((id): SkillPackDTO => ({
        id,
        name: id,
        author: null,
        kind: "local",
        repoUrl: null,
        homepage: null,
        description: "",
        count: 0,
      })),
  ];

  const showPack = (id: string) => {
    setCollapsed((c) => c.filter((x) => x !== id));
    // packs have no page of their own: this goes to the pack's section, once it is open
    requestAnimationFrame(() => {
      const heading = document.getElementById(`${sectionId(id)}-title`);
      heading?.closest("section")?.scrollIntoView({
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
      heading?.closest("button")?.focus({ preventScroll: true });
    });
  };

  return (
    <div className="space-y-12">
      {ordered.length > 1 && (
        <nav aria-label="Skill packs" className="flex flex-wrap gap-1.5">
          {ordered.map((pack) => (
            <button key={pack.id} type="button" onClick={() => showPack(pack.id)} className={chip}>
              {pack.name}
              <span className="text-[13px] tabular-nums opacity-75">{byPack.get(pack.id)?.length ?? 0}</span>
            </button>
          ))}
        </nav>
      )}
      {ordered.map((pack) => {
        const list = byPack.get(pack.id) ?? [];
        const open = !collapsed.includes(pack.id);
        const panelId = sectionId(pack.id);
        return (
          <section
            key={pack.id}
            aria-labelledby={`${panelId}-title`}
            className="scroll-mt-[calc(var(--topbar-h)+1rem)] space-y-5"
          >
            <header className="space-y-2">
              <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() => setCollapsed((c) => (open ? [...c, pack.id] : c.filter((x) => x !== pack.id)))}
                  className="group flex min-w-0 items-center gap-2 rounded-full text-left"
                >
                  <ChevronDown
                    className={cn(
                      "size-5 shrink-0 text-ink-muted transition-transform duration-150",
                      !open && "-rotate-90",
                    )}
                    aria-hidden
                  />
                  <h2
                    id={`${panelId}-title`}
                    className="truncate text-[20px] leading-[1.2] font-medium tracking-[-0.015em] text-ink"
                  >
                    {pack.name}
                  </h2>
                </button>
                <p className="pt-1 text-[14px] text-ink-muted">
                  {[pack.author, KIND_LABEL[pack.kind], `${list.length} skill${list.length === 1 ? "" : "s"}`]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <div className="ml-auto flex gap-2">
                  {pack.homepage && (
                    <a
                      href={pack.homepage}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-[13px] font-medium text-ink-secondary hover:bg-selected hover:text-ink"
                    >
                      <Globe className="size-3.5" aria-hidden /> Website
                    </a>
                  )}
                  {pack.repoUrl && (
                    <a
                      href={pack.repoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-[13px] font-medium text-ink-secondary hover:bg-selected hover:text-ink"
                    >
                      <ExternalLink className="size-3.5" aria-hidden /> Repository
                    </a>
                  )}
                </div>
              </div>
              {pack.description && <p className="max-w-3xl text-sm text-ink-muted">{pack.description}</p>}
            </header>
            {open && (
              <div id={panelId}>
                {view === "grid" ? (
                  <div className={CARDS}>
                    {list.map((r) => (
                      <ResourceCard
                        key={r.id}
                        resource={r}
                        selected={selection.includes(r.id)}
                        selecting={selection.length > 0}
                        onToggle={toggle(r.id)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col gap-1">
                    {list.map((r) => (
                      <ResourceRow
                        key={r.id}
                        resource={r}
                        selected={selection.includes(r.id)}
                        selecting={selection.length > 0}
                        onToggle={toggle(r.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
