import { Boxes, Check, Component, Copy, LayoutDashboard, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Working } from "@/components/brand";
import { useFilterFlip, usePush } from "@/components/library-motion";
import { rememberPicture } from "@/components/picture-motion";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { Card as CardData, DraftCard } from "../shared/api";
import { FACETS, kept, type FacetKey, type Picked } from "../shared/find";
import { Locked, useOwner, type Loaded } from "./owner-api";
import { go, tabHref, type Tab } from "./router";
import { focus, GUTTER } from "./shell";
import Link from "./shim/link";
import { boot, copy, useStore } from "./store";
import { INSTALL, nf, picture, plural } from "./words";

export const CARDS = "grid grid-cols-1 gap-(--card-gap) sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";
const TILE = "plate plate-silver edge-light flex min-w-0 flex-col gap-2.5 rounded-(--card-radius) p-2 pb-2.5";
const FRAME =
  "relative block aspect-[8/5] w-full max-w-full overflow-hidden rounded-(--picture-radius) bg-canvas transition-[filter] duration-(--t-fast) group-hover:brightness-108";
const chip =
  "inline-flex h-8 items-center gap-1.5 rounded-full satin edge-light bg-surface px-3 text-[14px] text-ink-secondary transition-colors duration-(--t-fast) outline-none hover:bg-selected hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid aria-pressed:bg-inverse aria-pressed:font-medium aria-pressed:text-on-inverse disabled:bg-transparent disabled:text-ink-subtle max-sm:h-11 [@media(pointer:coarse)]:h-11";
const tabLook =
  "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] whitespace-nowrap text-ink-secondary transition-colors duration-(--t-fast) outline-none hover:bg-surface-raised hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid aria-[current=page]:bg-selected aria-[current=page]:font-medium aria-[current=page]:text-ink lg:h-9";
const KIND_ICON = { Project: LayoutDashboard, Component, Kit: Boxes };

interface Tile {
  id: string;
  href: string;
  card: Pick<CardData, "name" | "kind" | "styles">;
  picture: string;
  meta: string;
  /** A design people can copy; without it the tile is the owner's draft or withdrawn design. */
  item?: CardData;
  status?: string;
}
const tileOf = (i: CardData): Tile => ({
  id: i.slug,
  href: `/d/${i.slug}`,
  card: i,
  picture: picture(i),
  meta: plural(i.copies, "copy", "copies"),
  item: i,
});

export function Card({
  tile,
  soon,
}: {
  tile: Tile;
  /** In the first row: its picture loads at once. */ soon?: boolean;
}) {
  const { copied, copying } = useStore();
  const { card, item, status } = tile;
  const Icon = KIND_ICON[card.kind];
  const done = !!item && copied === item.slug;
  const busy = !!item && copying === item.slug;
  return (
    <article
      data-card
      className={cn(
        TILE,
        "group relative transition-[scale] duration-(--t-fast) ease-(--ease-arrive) motion-safe:has-[[data-open]:active]:scale-[0.988]",
      )}
    >
      <div data-frame className={FRAME}>
        <img
          src={tile.picture}
          alt=""
          loading={soon ? "eager" : "lazy"}
          decoding="async"
          className="size-full object-cover object-top"
        />
        {status && (
          <span className="absolute bottom-2 left-2 inline-flex h-6 items-center rounded-full bg-canvas px-2.5 text-[12px] font-medium text-ink">
            {status}
          </span>
        )}
        <span className="pointer-events-none absolute top-2 right-2 inline-flex h-6 items-center gap-1 rounded-full bg-canvas px-2.5 text-[12px] font-medium text-ink opacity-0 transition-opacity duration-(--t-fast) group-focus-within:opacity-100 group-hover:opacity-100">
          <span className="font-normal text-ink-secondary">Style</span>
          {card.styles[0]}
        </span>
      </div>
      <div className="flex h-7 min-w-0 items-center gap-2 px-1.5 text-[14px] leading-5">
        <span className="grid size-5 shrink-0 place-items-center text-ink-secondary">
          <Icon className="size-4" aria-hidden />
        </span>
        <h3 className="min-w-0 flex-1 truncate font-medium text-ink">
          <Link
            href={tile.href}
            data-open
            title={card.name}
            onClick={(e) =>
              rememberPicture(tile.id, e.currentTarget.closest("[data-card]")!.querySelector("[data-frame]"))
            }
            className="max-w-full truncate rounded py-0.5 decoration-ink-muted underline-offset-3 outline-none after:absolute after:inset-0 after:rounded-(--card-radius) hover:underline focus-visible:after:outline-2 focus-visible:after:outline-offset-3 focus-visible:after:outline-accent-text focus-visible:after:outline-solid"
          >
            {card.name}
          </Link>
        </h3>
        <span
          className={cn(
            "shrink-0 text-[13px] text-ink-muted tabular-nums transition-opacity duration-(--t-fast)",
            item && "pointer-fine:group-focus-within:opacity-0 pointer-fine:group-hover:opacity-0",
            (done || busy) && "opacity-0",
          )}
        >
          {tile.meta}
        </span>
        {item && (
          <button
            type="button"
            onClick={() => copy(item, "prompt")}
            aria-label={`Copy the prompt of ${card.name}`}
            className={cn(
              "absolute right-2 bottom-2.5 z-10 inline-flex h-7 items-center gap-1.5 rounded-full bg-surface-raised satin px-2.5 text-[13px] font-medium text-ink opacity-0 transition-opacity duration-(--t-fast) outline-none group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-selected focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent-text focus-visible:outline-solid pointer-coarse:hidden [&_svg]:size-3.5",
              (done || busy) && "opacity-100",
            )}
          >
            {done ? (
              <>
                <Check aria-hidden /> Copied
              </>
            ) : busy ? (
              <>
                <Working /> Copying
              </>
            ) : (
              <>
                <Copy aria-hidden /> Copy prompt
              </>
            )}
          </button>
        )}
      </div>
      <span className="sr-only">{status ?? card.kind}</span>
    </article>
  );
}
export const ItemCard = ({ item, soon }: { item: CardData; soon?: boolean }) => (
  <Card tile={tileOf(item)} soon={soon} />
);

export function CopyLine({
  text,
  label,
  primary,
  wrap,
  className,
}: {
  text: string;
  label: string;
  primary?: boolean;
  /** A sentence to read, not a command: on a phone it takes the lines it needs. */
  wrap?: boolean;
  className?: string;
}) {
  const [done, setDone] = useState(false);
  const code = useRef<HTMLElement>(null);
  const press = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1800);
    } catch {
      // the browser said no: the text is selected, ready for the keyboard
      if (code.current) getSelection()?.selectAllChildren(code.current);
    }
  };
  return (
    <div
      className={cn(
        "edge-light flex min-w-0 items-center gap-3 rounded-full plate py-1.5 pr-1.5 pl-4",
        wrap && "max-sm:rounded-3xl",
        className,
      )}
    >
      <code
        ref={code}
        className={cn(
          "min-w-0 flex-1 truncate font-mono text-[13px] text-ink-secondary",
          wrap && "max-sm:whitespace-normal",
        )}
        title={text}
      >
        {text}
      </code>
      <Button
        size="sm"
        variant={primary ? "default" : "secondary"}
        aria-label={done ? "Copied" : label}
        className="min-w-[84px] max-lg:h-11"
        onClick={press}
      >
        {done ? <Check /> : <Copy />} {done ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="grid gap-x-3 sm:grid-cols-[116px_minmax(0,1fr)]">
      <p aria-hidden className="text-[14px] leading-8 text-ink-muted">
        {label}
      </p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

const TABS: [Tab, string][] = [
  ["all", "Everything"],
  ["Project", "Projects"],
  ["Component", "Components"],
  ["Kit", "Kits"],
];

export function Library({ tab }: { tab: Tab }) {
  const { items, me } = useStore();
  const owner = me?.role === "owner";
  const special = tab === "drafts" || tab === "withdrawn";
  const [sort, setSort] = useState("copied");
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Picked>({});
  const count = Object.values(picked).flat().length;
  const { wall, capture: capturePush } = usePush(open);
  const inTab = useMemo(() => (tab === "all" ? items : items.filter((i) => i.kind === tab)), [items, tab]);
  const shown = useMemo(
    () =>
      inTab
        .filter((i) => kept(i, picked))
        .sort((a, b) =>
          sort === "new"
            ? b.updated.localeCompare(a.updated) || b.copies - a.copies
            : b.copies - a.copies || a.name.localeCompare(b.name),
        ),
    [inTab, picked, sort],
  );
  const { grid, capture } = useFilterFlip(shown);
  const change = (next: Picked) => {
    capture((slug) =>
      kept(
        items.find((i) => i.slug === slug)!,
        next,
      ),
    );
    setPicked(next);
  };
  const flip = (key: FacetKey, v: string) => {
    const now = picked[key] ?? [];
    change({ ...picked, [key]: now.includes(v) ? now.filter((x) => x !== v) : [...now, v] });
  };
  const pick = (t: Tab) => {
    if (!special && t !== "drafts" && t !== "withdrawn")
      capture((slug) => t === "all" || items.find((i) => i.slug === slug)?.kind === t);
    setPicked({});
    go(tabHref(t), { keepScroll: true });
  };
  const bar = useRef<HTMLElement>(null);
  // on a phone the row scrolls: keep the open tab in sight
  useEffect(() => {
    const el = bar.current?.querySelector<HTMLElement>("[aria-current=page]");
    if (el && bar.current) bar.current.scrollLeft = el.offsetLeft - 60;
  }, [tab]);
  const tabs = owner ? ([...TABS, ["drafts", "Drafts"], ["withdrawn", "Withdrawn"]] as [Tab, string][]) : TABS;
  return (
    <div className="flex flex-1 flex-col">
      {me && <h1 className="sr-only">{tab === "drafts" ? "Drafts" : tab === "withdrawn" ? "Withdrawn" : "Library"}</h1>}
      {!me && (
        <section
          aria-label="What this is"
          className={cn(GUTTER, "flex flex-wrap items-center justify-between gap-x-10 gap-y-4 pt-7 pb-4")}
        >
          <h1 className="max-w-[30ch] text-(length:--intro-size) leading-[1.12] font-medium tracking-[-0.03em] text-balance text-ink sm:max-w-none">
            Finished designs Claude Code builds your app from.
          </h1>
          <CopyLine
            primary
            text={INSTALL}
            label="Copy the install command"
            className="w-full max-w-[560px] lg:w-auto"
          />
        </section>
      )}
      <div className={cn(GUTTER, "flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-3 pb-[18px]")}>
        <nav
          ref={bar}
          aria-label="In the library"
          className="-mx-4 flex max-w-[100vw] [scrollbar-width:none] gap-1 overflow-x-auto px-4 md:-mx-5 md:px-5 lg:mx-0 lg:px-0"
        >
          {tabs.map(([id, label]) => (
            <Link
              key={id}
              href={tabHref(id)}
              aria-current={tab === id ? "page" : undefined}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                pick(id);
              }}
              className={tabLook}
            >
              {label}
              {id === "drafts" && !!me?.drafts && (
                <span className="text-[13px] text-ink-muted tabular-nums">{me.drafts}</span>
              )}
            </Link>
          ))}
        </nav>
        {!special && (
          <div className="ml-auto flex items-center gap-2 max-lg:ml-0">
            <Select
              value={sort}
              onValueChange={(v) => {
                capture();
                setSort(v);
              }}
            >
              <SelectTrigger
                className="border-0 bg-transparent px-3 hover:bg-surface-raised max-lg:data-[size=default]:h-11 dark:bg-transparent dark:hover:bg-surface-raised"
                aria-label={`${sort === "new" ? "Newest first" : "Most copied"}, order`}
              >
                <SelectValue>{sort === "new" ? "Newest first" : "Most copied"}</SelectValue>
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="copied">Most copied</SelectItem>
                <SelectItem value="new">Newest first</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="secondary"
              aria-expanded={open}
              aria-controls="filters"
              onClick={() => {
                capturePush();
                setOpen(!open);
              }}
              className="max-lg:h-11"
            >
              <SlidersHorizontal aria-hidden /> Filters
              {count > 0 && <span className="text-[13px] text-ink-muted tabular-nums">{count}</span>}
            </Button>
          </div>
        )}
      </div>
      <div className={cn(GUTTER, "flex-1 pb-20")}>
        {special ? (
          owner ? (
            <Kept tab={tab} />
          ) : (
            <Empty title="Only the owner sees this" body="The published designs are in the library.">
              <Button variant="secondary" onClick={() => go("/")}>
                See the library
              </Button>
            </Empty>
          )
        ) : (
          <>
            {open && (
              <div
                id="filters"
                role="group"
                aria-label="Filters"
                className="grid gap-2.5 pt-0.5 pb-6 motion-safe:animate-in motion-safe:duration-(--t-slow) motion-safe:fade-in"
              >
                {FACETS.map(({ key, label, of }) => {
                  const others = { ...picked, [key]: [] };
                  const values = [...new Set(inTab.flatMap((i) => [...of(i)]))]
                    .map((v) => ({ v, n: inTab.filter((i) => of(i).includes(v) && kept(i, others)).length }))
                    .sort((a, b) => b.n - a.n || a.v.localeCompare(b.v));
                  if (values.length < 2) return null;
                  return (
                    <Row key={key} label={label}>
                      {values.map(({ v, n }) => {
                        const on = !!picked[key]?.includes(v);
                        return (
                          <button
                            key={v}
                            type="button"
                            aria-pressed={on}
                            disabled={!n && !on}
                            onClick={() => flip(key, v)}
                            className={chip}
                          >
                            {v}
                            <span className="text-[13px] tabular-nums opacity-75">{n}</span>
                          </button>
                        );
                      })}
                    </Row>
                  );
                })}
                {count > 0 && (
                  <Row label="Shown">
                    <span className="flex min-h-8 items-center gap-2 text-[14px] text-ink">
                      {shown.length} of {inTab.length}
                      <Button variant="ghost" size="sm" className="max-lg:h-11" onClick={() => change({})}>
                        Clear filters
                      </Button>
                    </span>
                  </Row>
                )}
              </div>
            )}
            <div ref={wall}>
              <h2 className="sr-only">Designs</h2>
              {shown.length ? (
                <div ref={grid} className={CARDS}>
                  {shown.map((i, n) => (
                    <div key={i.slug} data-flip-id={i.slug} className="min-w-0">
                      <ItemCard item={i} soon={n < 4} />
                    </div>
                  ))}
                </div>
              ) : count ? (
                <Empty title="Nothing matches these filters" body="Try fewer filters.">
                  <Button variant="secondary" onClick={() => change({})}>
                    <X /> Clear filters
                  </Button>
                </Empty>
              ) : tab === "all" ? (
                <Empty title="Nothing here yet" body="The first designs are on their way." />
              ) : (
                <Empty
                  title={`No ${TABS.find(([t]) => t === tab)![1].toLowerCase()} yet`}
                  body="The rest of the library is ready to copy."
                >
                  <Button variant="secondary" onClick={() => pick("all")}>
                    See everything
                  </Button>
                </Empty>
              )}
              <p className="sr-only" aria-live="polite">
                {plural(shown.length, "design")}
              </p>
            </div>
          </>
        )}
      </div>
      {!special && <Foot />}
    </div>
  );
}

/** The owner's drafts, or what they took out of the library. */
function Kept({ tab }: { tab: "drafts" | "withdrawn" }) {
  const got = useOwner<{ drafts?: DraftCard[]; items?: CardData[] }>(`/api/admin/${tab}`);
  return (
    <Locked of={got} loading={<Tiles />}>
      {(d) => {
        const tiles: Tile[] =
          tab === "drafts"
            ? (d.drafts ?? []).map((x) => ({
                id: x.id,
                href: `/drafts/${x.id}`,
                card: x,
                picture: picture({ media: x.id }),
                status: "Draft",
                meta: (x.replaces ? `Version ${x.replaces + 1}` : "New") + (x.errors ? `, ${x.errors} to decide` : ""),
              }))
            : (d.items ?? []).map((i) => ({
                ...tileOf(i),
                item: undefined,
                status: "Withdrawn",
                meta: `${nf(i.copies)} ${i.copies === 1 ? "copy stays" : "copies stay"}`,
              }));
        if (!tiles.length)
          return tab === "drafts" ? (
            <Empty
              title="No drafts waiting"
              body="Open one of your designs in PIVOT and choose Prepare for the library."
            />
          ) : (
            <Empty title="Nothing withdrawn" body="Designs you take out of the library are kept here." />
          );
        return (
          <div className={CARDS}>
            {tiles.map((t) => (
              <Card key={t.id} tile={t} />
            ))}
          </div>
        );
      }}
    </Locked>
  );
}
export type { Loaded };

export function Tiles({ n = 4 }: { n?: number }) {
  return (
    <div className={CARDS} role="status" aria-label="Loading">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className={TILE}>
          <div className={cn(FRAME, "motion-safe:animate-pulse")} />
          <div className="mx-1.5 my-1.5 h-4 w-2/5 rounded-full bg-canvas motion-safe:animate-pulse" />
        </div>
      ))}
    </div>
  );
}

export function Empty({
  title,
  body,
  children,
  className,
}: {
  title: string;
  body: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid place-items-center py-24 text-center", className)}>
      <div className="flex max-w-sm flex-col items-center gap-3">
        <div className="space-y-1">
          <p className="text-[18px] font-medium">{title}</p>
          <p className="text-[15px] text-ink-muted">{body}</p>
        </div>
        {children}
      </div>
    </div>
  );
}

const PAPERS: Record<string, [string, string[]]> = {
  Licence: [
    "What you may do with a design",
    [
      "Use it and change it in your own work and in your clients’.",
      "Don’t sell it or pass it on as a design, a template or a kit.",
      "The licence comes with the files you copy.",
    ],
  ],
  Terms: [
    "Using the library",
    ["One account for each person.", "30 copies an hour.", "Accounts that copy the library in bulk are blocked."],
  ],
  Privacy: [
    "What is kept about you",
    [
      "Your name, your email and which account you signed in with.",
      "What you copied, when, and in which way.",
      "Delete your account and all of it goes. The counts stay, without your name.",
    ],
  ],
};
export function Foot() {
  const [open, setOpen] = useState(false);
  const [paper, setPaper] = useState("Licence");
  return (
    <footer
      className={cn(
        GUTTER,
        "flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-divider py-4 text-[13px] text-ink-muted",
      )}
    >
      {Object.keys(PAPERS).map((x) => (
        <button
          key={x}
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            setPaper(x);
            setOpen(true);
          }}
          className={cn("min-h-8 rounded hover:text-ink max-lg:min-h-11", focus)}
        >
          {x}
        </button>
      ))}
      {!boot.open && !boot.shut && <span className="ml-auto">Closed: only you see the library</span>}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{PAPERS[paper][0]}</DialogTitle>
            <DialogDescription className="sr-only">{paper}</DialogDescription>
          </DialogHeader>
          <ul className="list-disc space-y-2 pl-5 text-[15px] text-ink-secondary">
            {PAPERS[paper][1].map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          {paper !== "Licence" && (
            <Link
              href={`/${paper.toLowerCase()}`}
              onClick={() => setOpen(false)}
              className={cn("justify-self-start rounded text-[15px] font-medium underline underline-offset-3", focus)}
            >
              Read it in full
            </Link>
          )}
        </DialogContent>
      </Dialog>
    </footer>
  );
}
