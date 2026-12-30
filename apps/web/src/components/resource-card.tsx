"use client";

import { Check, Copy, ExternalLink, ImageOff, XCircle } from "lucide-react";
import Link from "next/link";
import { useState, type CSSProperties, type MouseEvent } from "react";
import { toast } from "sonner";
import { TAG_KIND_LABELS, TYPE_DEFS, type ResourceDTO } from "@pivot/core/types";
import { PivotMark } from "@/components/brand";
import { componentMeta } from "@/components/component-detail";
import { KIND_LABEL, myDesignMeta } from "@/components/my-design-detail";
import { rememberPicture } from "@/components/picture-motion";
import { TypeIcon } from "@/components/type-icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCopyResource } from "@/hooks/use-copy-resource";
import { api, assetUrl, faviconUrl, useInvalidate } from "@/lib/api";
import { openableUrl } from "@/lib/url";
import { cn } from "@/lib/utils";

export function hostOf(url: string | null) {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** The wall big pictures sit on (design sessions): three equal ones a row on a computer, two on a tablet, one on a phone. */
export const WALL = "grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3";

/** The wall saved items sit on: more columns as the window grows, so a card stays about 290 to 400px wide. */
export const CARDS =
  "grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 min-[105rem]:grid-cols-5 min-[135rem]:grid-cols-6";

/** A card: a metal tile that holds the picture and its caption. */
export const TILE = "plate edge-light flex min-w-0 flex-col gap-2.5 rounded-[18px] p-2 pb-2.5";

/** The picture in a card, 8:5, showing the top of the page. */
export const FRAME =
  "relative block aspect-[8/5] w-full max-w-full overflow-hidden rounded-[11px] bg-canvas transition-[filter] duration-(--t-fast) group-hover:brightness-108";

function stop(e: MouseEvent) {
  e.preventDefault();
  e.stopPropagation();
}

/** Plain-text excerpt for a note card: no frontmatter, no markdown syntax. */
function excerpt(r: ResourceDTO) {
  if (r.type === "skill" && r.description) return r.description;
  return r.content
    .replace(/^---[\s\S]*?---\s*/, "")
    .replace(/^#+\s*/gm, "")
    .replace(/^[-*]\s+(\[[ x]\]\s*)?/gim, "")
    .replace(/[*_`>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
}

export function SelectBox({
  selected,
  onToggle,
  visible,
}: {
  selected: boolean;
  onToggle: (e: MouseEvent) => void;
  visible: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      aria-label={selected ? "Deselect" : "Select"}
      onClick={(e) => {
        stop(e);
        onToggle(e);
      }}
      className={cn(
        "absolute top-2 left-2 z-10 grid size-7 place-items-center rounded-full transition-opacity duration-(--t-fast) [@media(pointer:coarse)]:size-9",
        selected
          ? "bg-inverse text-on-inverse opacity-100"
          : "bg-canvas text-ink inset-ring-2 inset-ring-edge group-hover:opacity-100 focus-visible:opacity-100",
        !selected && (visible ? "opacity-100" : "opacity-0"),
      )}
    >
      {selected && <Check className="size-3.5" strokeWidth={3} />}
    </button>
  );
}

function CardActions({ resource, small, className }: { resource: ResourceDTO; small?: boolean; className?: string }) {
  const copy = useCopyResource();
  const def = TYPE_DEFS[resource.type];
  const href = openableUrl(resource.sourceUrl);
  const pill = cn(
    "grid place-items-center rounded-full transition-colors duration-(--t-fast)",
    small
      ? "hover:bg-selected-raised size-7 bg-selected text-ink"
      : "size-8 text-ink-secondary hover:bg-selected hover:text-ink",
  );
  return (
    <div
      className={cn(
        "flex gap-1.5 opacity-0 transition-opacity duration-(--t-fast) group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:hidden",
        className,
      )}
    >
      {href && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className={pill}
              aria-label="Open source URL"
              onClick={(e) => {
                stop(e);
                window.open(href, "_blank", "noopener,noreferrer");
              }}
            >
              <ExternalLink className="size-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Open source</TooltipContent>
        </Tooltip>
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className={pill}
            aria-label={def.content === "none" ? "Copy as context" : "Copy content"}
            onClick={(e) => {
              stop(e);
              copy(resource);
            }}
          >
            <Copy className="size-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent>{def.content === "none" ? "Copy as context" : "Copy"}</TooltipContent>
      </Tooltip>
    </div>
  );
}

/** A component's preview image on 21st.dev, shown by its link (PIVOT never copies 21st's media). */
const componentPreview = (r: ResourceDTO) =>
  r.type === "component" && !r.coverAssetId ? (componentMeta(r.meta)?.previewImageUrl ?? null) : null;

/** A capture at work: the mark turns while PIVOT takes the pictures. It reports a state, never a made-up percentage. */
function Capturing({ resource }: { resource: ResourceDTO }) {
  const invalidate = useInvalidate();
  const [stopping, setStopping] = useState(false);
  const cancel = async (e: MouseEvent) => {
    stop(e);
    setStopping(true);
    try {
      await api(`/api/resources/${resource.id}/capture`, { method: "DELETE" });
      toast.success("Capture cancelled");
      invalidate(resource.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel the capture");
      setStopping(false);
    }
  };
  return (
    <div className="flex size-full flex-col items-center justify-center gap-3">
      <PivotMark busy="turn" className="size-14" />
      <p className="text-[14px] text-ink-secondary">Taking pictures of the page</p>
      <button
        type="button"
        disabled={stopping}
        onClick={cancel}
        className="h-8 rounded-full bg-surface-raised px-3.5 text-[13px] font-medium text-ink transition-colors duration-(--t-fast) hover:bg-selected disabled:text-ink-subtle"
      >
        Cancel
      </button>
    </div>
  );
}

function Cover({ resource }: { resource: ResourceDTO }) {
  const colors = Array.isArray(resource.meta.colors) ? (resource.meta.colors as string[]) : [];
  const [previewFailed, setPreviewFailed] = useState(false);
  const preview = componentPreview(resource);
  if (preview && !previewFailed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={preview}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        className="size-full object-cover object-top"
        onError={() => setPreviewFailed(true)}
      />
    );
  }
  if (resource.coverAssetId) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={assetUrl(resource.coverAssetId, { thumb: true })}
        alt=""
        loading="lazy"
        className="size-full object-cover object-top"
        onError={(e) => {
          // SVG and video covers have no raster thumbnail; fall back to the original file.
          const img = e.currentTarget;
          if (!img.dataset.fallback) {
            img.dataset.fallback = "1";
            img.src = assetUrl(resource.coverAssetId!);
            img.className = "size-full object-contain p-8";
          }
        }}
      />
    );
  }
  if (colors.length) {
    return (
      <div className="flex size-full">
        {colors.slice(0, 8).map((c, i) => (
          <div key={`${c}-${i}`} className="h-full flex-1" style={{ background: c }} />
        ))}
      </div>
    );
  }
  if (resource.captureStatus === "pending") return <Capturing resource={resource} />;
  // a source is a site: without a picture its icon and name stand in, so one can be told from the next
  if (resource.type === "source") return <SiteCover resource={resource} />;
  return (
    <div className="grid size-full place-items-center text-ink-subtle">
      {resource.captureStatus === "failed" ? (
        <ImageOff className="size-6" aria-label="No preview" />
      ) : (
        <TypeIcon type={resource.type} className="size-7" />
      )}
    </div>
  );
}

function SiteCover({ resource }: { resource: ResourceDTO }) {
  const [noIcon, setNoIcon] = useState(false);
  const host = hostOf(resource.sourceUrl);
  return (
    <div className="flex size-full flex-col items-center justify-center gap-3 px-6 text-center">
      {host && !noIcon && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={faviconUrl(host)} alt="" loading="lazy" className="size-8" onError={() => setNoIcon(true)} />
      )}
      <span className="line-clamp-2 text-[20px] leading-[1.25] font-medium tracking-[-0.015em] text-ink">
        {resource.title}
      </span>
    </div>
  );
}

type FullShot = NonNullable<ResourceDTO["fullShot"]>;

/**
 * A reference's full-page screenshot in the 8:5 frame: it rests on the top of the page and, on hover or
 * keyboard focus, scrolls to the bottom at a steady pace like a screen recording, then glides back.
 */
function ScrollShot({ shot }: { shot: FullShot }) {
  const ratio = shot.width && shot.height ? shot.height / shot.width : 0;
  // The frame is 8:5, so the page is ratio / 0.625 frames tall; travel about one frame per second.
  const frames = ratio / 0.625 - 1;
  const scrolls = frames > 0.1;
  const seconds = Math.min(30, Math.max(1.5, frames * 1.1));
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={assetUrl(shot.id, { preview: true })}
      alt=""
      loading="lazy"
      style={{ "--scroll-duration": `${seconds.toFixed(1)}s` } as CSSProperties}
      className={cn(
        "absolute inset-x-0 top-0 h-auto w-full max-w-none transition-transform duration-500 ease-out",
        scrolls &&
          "motion-safe:group-hover:[transform:translateY(calc(-100%_+_100cqh))] motion-safe:group-hover:[transition:transform_var(--scroll-duration)_linear] motion-safe:group-focus-visible:[transform:translateY(calc(-100%_+_100cqh))] motion-safe:group-focus-visible:[transition:transform_var(--scroll-duration)_linear]",
      )}
    />
  );
}

interface CardProps {
  resource: ResourceDTO;
  selected: boolean;
  selecting: boolean;
  onToggle: (e: MouseEvent) => void;
  /** Replaces what stands beside the name (a card) or under it (a row). */
  meta?: string;
}

/** Beside a card's name: where it is from. */
function placeOf(r: ResourceDTO) {
  const c = r.type === "component" ? componentMeta(r.meta) : null;
  if (c) return `@${c.author.username}`;
  const d = r.type === "my_design" ? myDesignMeta(r.meta) : null;
  if (d) return d.source.project || KIND_LABEL[d.kind] || TYPE_DEFS[r.type].label;
  return (TYPE_DEFS[r.type].visual && hostOf(r.sourceUrl)) || TYPE_DEFS[r.type].label;
}

function metaLine(r: ResourceDTO) {
  const def = TYPE_DEFS[r.type];
  const c = r.type === "component" ? componentMeta(r.meta) : null;
  if (c) {
    const licence = c.licence.spdx || c.licence.name || "licence unknown";
    return [hostOf(r.sourceUrl) ?? "21st.dev", `@${c.author.username}`, licence].join(" · ");
  }
  const d = r.type === "my_design" ? myDesignMeta(r.meta) : null;
  if (d) return [KIND_LABEL[d.kind] ?? def.label, d.source.project].filter(Boolean).join(" · ");
  if (def.visual) return hostOf(r.sourceUrl) ?? def.label;
  if (r.type === "skill")
    return [(r.meta.invocation as string) || def.label, r.meta.readonly ? "plugin" : ""].filter(Boolean).join(" · ");
  const purpose = (r.meta.whenToUse as string) || (r.meta.purpose as string) || r.description;
  return [def.label, purpose].filter(Boolean).join(" · ");
}

/** The site's icon on a 20px tile; a letter when the site has none, the type's icon when there is no site. */
function SiteIcon({ resource }: { resource: ResourceDTO }) {
  const host = /^https?:/i.test(resource.sourceUrl ?? "") ? hostOf(resource.sourceUrl) : null;
  const [failed, setFailed] = useState(false);
  return (
    <span
      aria-hidden
      className="grid size-5 shrink-0 place-items-center overflow-hidden rounded-[6px] bg-selected text-ink-secondary"
    >
      {host && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={faviconUrl(host)} alt="" loading="lazy" className="size-3.5" onError={() => setFailed(true)} />
      ) : host ? (
        <span className="text-[12px] leading-none font-medium">{host[0].toUpperCase()}</span>
      ) : (
        <TypeIcon type={resource.type} className="size-3" />
      )}
    </span>
  );
}

/** A card's first facet (or tag), on the picture's top-right while hovered or focused; Select has the top-left. */
function HoverChip({ resource }: { resource: ResourceDTO }) {
  const t = [...resource.tags].sort((a, b) => Number(a.kind === "tag") - Number(b.kind === "tag"))[0];
  if (!t) return null;
  return (
    <span className="pointer-events-none absolute top-2 right-2 inline-flex h-6 max-w-[70%] items-center gap-1 rounded-full bg-canvas px-2.5 text-[12px] font-medium text-ink opacity-0 transition-opacity duration-(--t-fast) group-hover:opacity-100 group-focus-visible:opacity-100">
      {t.kind !== "tag" && <span className="font-normal text-ink-secondary">{TAG_KIND_LABELS[t.kind]}</span>}
      <span className="truncate">{t.name}</span>
    </span>
  );
}

/**
 * A saved item on the wall: PIVOT's own card from before Titanium, asked back by the owner on 2026-12-30, now a metal
 * tile. The picture, then one line: the site's icon, the name and where it is from. Hovering lights the picture and shows
 * its first facet; Open source and Copy take the place of the site, Select the picture's corner.
 */
export function ResourceCard({
  resource,
  selected = false,
  selecting = false,
  onToggle,
  meta,
}: Pick<CardProps, "resource"> & /** without onToggle it only opens */ Partial<CardProps>) {
  const def = TYPE_DEFS[resource.type];
  const onClick = (e: MouseEvent<HTMLElement>) => {
    if (onToggle && (selecting || e.shiftKey || e.metaKey)) {
      stop(e);
      onToggle(e);
      return;
    }
    rememberPicture(resource.id, e.currentTarget.querySelector("[data-frame]"));
  };
  const isCode = def.content === "code" || def.content === "json";
  const shot = resource.type === "reference" ? resource.fullShot : null;
  const c = resource.type === "component" ? componentMeta(resource.meta) : null;
  const rejected = c?.review?.verdict === "rejected" && c.review.codeSha256 === c.codeSha256;

  return (
    <Link
      href={`/r/${resource.id}`}
      onClick={onClick}
      className={cn(
        TILE,
        "group transition-[scale] duration-(--t-fast) ease-(--ease-arrive) motion-safe:active:scale-[0.988]",
        selected && "outline-2 outline-offset-3 outline-ink outline-solid",
      )}
    >
      <div
        data-frame
        className={cn(
          FRAME,
          // the scroll distance is measured against the frame's own height (cqh)
          shot && "[container-type:size]",
        )}
      >
        {shot ? (
          <ScrollShot shot={shot} />
        ) : def.visual ? (
          <Cover resource={resource} />
        ) : (
          <div className="flex size-full flex-col justify-between gap-3 p-4">
            {isCode ? (
              <pre className="line-clamp-5 overflow-hidden font-mono text-xs leading-relaxed whitespace-pre-wrap text-ink-muted">
                {resource.content.slice(0, 400) || "Empty"}
              </pre>
            ) : (
              <p className="line-clamp-4 text-[17px] leading-[1.3] font-medium tracking-[-0.01em] text-ink">
                {excerpt(resource) || <span className="text-ink-subtle">Empty</span>}
              </p>
            )}
            <TypeIcon type={resource.type} className="size-4 text-ink-subtle" />
          </div>
        )}
        {rejected && (
          <span className="absolute bottom-2 left-2 inline-flex h-6 items-center gap-1.5 rounded-full bg-canvas px-2.5 text-[12px] font-medium text-danger">
            <XCircle className="size-3.5" aria-hidden /> Rejected
          </span>
        )}
        {onToggle && <SelectBox selected={selected} onToggle={onToggle} visible={selecting} />}
        <HoverChip resource={resource} />
      </div>
      <div data-caption className="relative flex h-7 min-w-0 items-center gap-2 px-1.5 text-[14px] leading-5">
        <SiteIcon resource={resource} />
        <h3 className="min-w-0 flex-1 truncate font-medium text-ink" title={resource.title}>
          {resource.title}
        </h3>
        {/* where it is from gives way to Open source and Copy while the card is hovered or focused */}
        <span className="max-w-[42%] min-w-16 shrink-0 truncate text-right text-[13px] text-ink-muted transition-opacity duration-(--t-fast) pointer-fine:group-focus-within:opacity-0 pointer-fine:group-hover:opacity-0">
          {meta ?? placeOf(resource)}
        </span>
        <CardActions resource={resource} small className="absolute right-1" />
      </div>
    </Link>
  );
}

export function ResourceRow({ resource, selected, selecting, onToggle, meta }: CardProps) {
  return (
    <Link
      href={`/r/${resource.id}`}
      onClick={(e) => {
        if (selecting || e.shiftKey || e.metaKey) {
          stop(e);
          onToggle(e);
        }
      }}
      className={cn(
        "group relative flex min-h-16 items-center gap-4 rounded-2xl px-3 transition-colors duration-(--t-fast) hover:bg-surface focus-visible:bg-surface",
        selected && "bg-selected hover:bg-selected",
      )}
    >
      <div data-frame className="pic-edge relative h-10 w-16 shrink-0 overflow-hidden rounded-lg bg-surface-raised">
        {componentPreview(resource) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={componentPreview(resource)!}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="size-full object-cover object-top"
            onError={(e) => (e.currentTarget.style.display = "none")}
          />
        ) : resource.coverAssetId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={assetUrl(resource.coverAssetId, { thumb: true })}
            alt=""
            loading="lazy"
            className="size-full object-cover object-top"
            onError={(e) => (e.currentTarget.style.display = "none")}
          />
        ) : (
          <div className="grid size-full place-items-center text-ink-subtle">
            <TypeIcon type={resource.type} className="size-4" />
          </div>
        )}
      </div>
      {/* columns share the room: name, where it is from, its tags, the date */}
      <div
        data-caption
        className="grid min-w-0 flex-1 items-center gap-x-6 md:grid-cols-[minmax(0,5fr)_minmax(0,3fr)] lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)_minmax(0,4fr)]"
      >
        <div className="truncate text-[15px] font-medium text-ink">{resource.title}</div>
        <div className="truncate text-[14px] text-ink-muted">{meta ?? metaLine(resource)}</div>
        <div className="hidden truncate text-[14px] text-ink-muted lg:block">
          {resource.tags.map((t) => t.name).join(", ")}
        </div>
      </div>
      {/* the date stands at the row's end; the row's controls take its place while it is hovered or selected */}
      <div className="grid shrink-0 items-center justify-items-end *:[grid-area:1/1]">
        <time
          data-caption
          className={cn(
            "hidden text-[13px] text-ink-muted tabular-nums transition-opacity duration-(--t-fast) group-focus-within:opacity-0 group-hover:opacity-0 sm:block",
            (selected || selecting) && "opacity-0",
          )}
          dateTime={resource.updatedAt}
        >
          {new Date(resource.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
        </time>
        <div className="flex items-center gap-3">
          <CardActions resource={resource} />
          <button
            type="button"
            role="checkbox"
            aria-checked={selected}
            aria-label={selected ? "Deselect" : "Select"}
            onClick={(e) => {
              stop(e);
              onToggle(e);
            }}
            className={cn(
              "grid size-6 shrink-0 place-items-center rounded-full transition-opacity duration-(--t-fast)",
              selected
                ? "bg-inverse text-on-inverse"
                : "opacity-0 inset-ring-2 inset-ring-edge group-hover:opacity-100 focus-visible:opacity-100",
              selecting && "opacity-100",
            )}
          >
            {selected && <Check className="size-3.5" strokeWidth={3} />}
          </button>
        </div>
      </div>
    </Link>
  );
}
