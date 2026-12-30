"use client";

import {
  Ellipsis,
  Folder,
  FolderPlus,
  Gem,
  Globe,
  Inbox,
  Layers,
  PenTool,
  Search,
  Settings,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { isAgentType, isOtherType, isResourceType, type ResourceDetailDTO } from "@pivot/core/types";
import { AddMenu } from "@/components/add-menu";
import { PivotWordmark } from "@/components/brand";
import { ModeSwitch } from "@/components/mode-switch";
import { marker, useMarker } from "@/components/nav-motion";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useUi } from "@/components/ui-store";
import { api, useCollections, useCounts, useInvalidate, useShowOther } from "@/lib/api";
import { cn } from "@/lib/utils";

const focus =
  "outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-accent-text";

type PlaceId = "library" | "my-designs" | "sessions" | "sources";
const PLACES: Record<PlaceId, { label: string; href: string; icon: LucideIcon }> = {
  library: { label: "Library", href: "/", icon: Layers },
  "my-designs": { label: "My designs", href: "/?type=my_design", icon: Gem },
  sessions: { label: "Sessions", href: "/design", icon: PenTool },
  sources: { label: "Sources", href: "/?type=source", icon: Globe },
};
const MODES: PlaceId[] = ["library", "sessions"];
const DOCK: PlaceId[] = ["library", "my-designs", "sessions", "sources"];

/** Where the page belongs, or null (Settings, Trash, captures). `among` decides how fine: the two modes, or the dock. */
function usePlace(among: PlaceId[]) {
  const pathname = usePathname();
  const asked = useSearchParams().get("type");
  // an item's page belongs where its type is listed; the query is the page's own, so it loads once
  const id = /^\/r\/([^/]+)/.exec(pathname)?.[1];
  const { data: item } = useQuery({
    queryKey: ["resource", id],
    queryFn: () => api<ResourceDetailDTO>(`/api/resources/${id}`),
    enabled: !!id,
  });
  const type = id ? item?.type : asked;
  if (pathname.startsWith("/design")) return "sessions";
  if (id && !type && among.includes("sources")) return null; // not loaded yet: light nothing rather than guess
  if (pathname === "/" || id) {
    if (among.includes("my-designs") && type === "my_design") return "my-designs";
    if (among.includes("sources") && type === "source") return "sources";
    return "library";
  }
  return pathname.startsWith("/collections/") ? "library" : null;
}

/** The place shown as current: the one just pressed, at once, until the route has caught up. */
function useShownPlace(among: PlaceId[]) {
  const place = usePlace(among);
  const routeKey = `${usePathname()}?${useSearchParams().toString()}`;
  const [pressed, setPressed] = useState<{ id: PlaceId; from: string } | null>(null);
  const shown = pressed?.from === routeKey ? pressed.id : place;
  return [place, shown, (id: PlaceId) => setPressed({ id, from: routeKey })] as const;
}

/** One of the header's three parts: 52px high, floating over the page. */
const island = "island edge-light flex h-[52px] min-w-0 items-center";

/**
 * The top bar of "Two modes" (design session 1b793901, approved 2026-12-29) as three islands (picked by the owner
 * 2026-12-30): the wordmark and the two modes (Library, Sessions); search; then light/dark, Inbox while something waits,
 * the ⋯ menu and Add. There is no bar behind them, so the space between belongs to the page (clicks go through). From
 * 1024px one row that stays at the top; below that search takes a second row, the islands scroll away with the page and
 * the places move to a dock at the bottom. `--topbar-h` is how much of the window they cover while scrolling.
 */
export function TopBar() {
  const pathname = usePathname();
  const sp = useSearchParams();
  const type = sp.get("type");
  const barRef = useRef<HTMLElement>(null);
  const [newCollection, setNewCollection] = useState(false);
  const showOther = useShowOther();
  // a hidden type's page doesn't turn Add into "Add a prompt", nor a type only the agent creates (a component)
  const preferType =
    pathname === "/" && isResourceType(type) && (showOther || !isOtherType(type)) && !isAgentType(type)
      ? type
      : undefined;
  // these pages have a main action of their own (Copy link, Approve, Place), so Add steps back: one primary per screen
  const ownAction =
    /^\/(r|design)\/[^/]+/.test(pathname) || (pathname === "/design" && sp.get("project") === "unsorted");

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const root = document.documentElement;
    const measure = () => {
      const pinned = getComputedStyle(bar).position === "sticky";
      root.style.setProperty("--topbar-h", `${pinned ? bar.offsetHeight : 0}px`);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(bar);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  return (
    <>
      <a
        href="#main"
        className="fixed top-[-60px] left-3 z-[60] rounded-full bg-inverse px-3.5 py-2 font-medium text-on-inverse focus:top-3"
      >
        Skip to content
      </a>
      <header
        ref={barRef}
        className="pointer-events-none z-40 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2.5 px-3 pt-2.5 *:pointer-events-auto md:px-4 lg:sticky lg:top-0 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-x-3 lg:px-5 lg:pt-3 xl:grid-cols-[1fr_minmax(0,440px)_1fr]"
      >
        <div className={cn(island, "gap-5 justify-self-start bar-metal px-3 min-[380px]:px-4 lg:pr-1.5 lg:pl-5")}>
          <Link
            href="/"
            aria-label="PIVOT home"
            className={cn("flex h-10 shrink-0 items-center rounded-lg text-ink", focus)}
          >
            <PivotWordmark className="h-5 lg:h-6" />
          </Link>
          <Modes />
        </div>
        <SearchPill className={cn(island, "max-lg:order-last max-lg:col-span-2")} />
        <div className={cn(island, "justify-self-end bar-metal px-1 lg:gap-1 lg:px-2")}>
          <ModeSwitch className="h-11 w-12 min-[380px]:w-14 lg:mr-1 lg:h-9" />
          <InboxLink className="size-9 max-lg:hidden" />
          <MoreMenu onNewCollection={() => setNewCollection(true)} />
          {!ownAction && (
            <div className="ml-1 sm:ml-2">
              <AddMenu preferType={preferType} onNewCollection={() => setNewCollection(true)} />
            </div>
          )}
        </div>
      </header>
      <Dock />
      <NewCollectionDialog open={newCollection} onOpenChange={setNewCollection} />
    </>
  );
}

/** How many design sessions wait for the owner, on the Sessions entry. */
function Waiting({ className }: { className?: string }) {
  const n = useCounts().data?.sessions ?? 0;
  if (!n) return null;
  return (
    <span
      className={cn(
        "grid h-5 min-w-5 place-items-center rounded-full bg-inverse px-1.5 text-[12px] leading-none font-medium text-on-inverse tabular-nums",
        className,
      )}
    >
      {n}
      <span className="sr-only"> waiting for you</span>
    </span>
  );
}

/** Library and Sessions: the two modes. */
function Modes() {
  const [place, shown, press] = useShownPlace(MODES);
  const ref = useRef<HTMLElement>(null);
  useMarker(ref, shown);
  return (
    <nav ref={ref} aria-label="Main" className="relative flex gap-0.5 rounded-full bg-canvas p-[3px] max-lg:hidden">
      <span data-mark aria-hidden className={marker} />
      {MODES.map((id) => {
        const { label, href, icon: Icon } = PLACES[id];
        return (
          <Link
            key={id}
            href={href}
            data-key={id}
            data-shown={shown === id || undefined}
            aria-current={place === id ? "page" : undefined}
            onClick={() => press(id)}
            className={cn(
              "relative flex h-[34px] items-center gap-2 rounded-full px-3.5 text-[14px] text-ink-secondary transition-colors duration-(--t-fast) hover:text-ink data-shown:font-medium data-shown:text-ink [&_svg]:size-4",
              focus,
            )}
          >
            <Icon aria-hidden />
            {label}
            {id === "sessions" && <Waiting />}
          </Link>
        );
      })}
    </nav>
  );
}

/** Opens search over everything (the command palette). `/` does too, from anywhere that isn't a text field. */
function SearchPill({ className }: { className?: string }) {
  const { setPaletteOpen } = useUi();
  const pathname = usePathname();
  const q = useSearchParams().get("q");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
      const dialog = document.querySelector('[role="dialog"],[role="menu"]');
      if (e.key === "/" && !typing && !dialog && !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setPaletteOpen]);
  const searched = q && /^\/($|collections\/|trash$)/.test(pathname) ? q : "";
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-keyshortcuts="/ Meta+K Control+K"
      onClick={() => setPaletteOpen(true)}
      className={cn(
        "gap-2.5 bg-canvas pr-3.5 pl-4.5 text-[14px] text-ink-muted transition-colors duration-(--t-fast) hover:bg-surface hover:text-ink",
        focus,
        className,
      )}
    >
      <Search className="size-4 shrink-0" aria-hidden />
      <span className={cn("flex-1 truncate text-left", searched && "text-ink")}>
        {searched ? (
          <>
            <span className="sr-only">Search everything, now </span>
            {searched}
          </>
        ) : (
          "Search everything"
        )}
      </span>
      <kbd
        aria-hidden
        className="hidden size-6 place-items-center rounded-[7px] bg-selected font-mono text-xs text-ink-secondary sm:grid [@media(pointer:coarse)]:hidden"
      >
        /
      </kbd>
    </button>
  );
}

const useInboxCount = () => {
  const { data: counts } = useCounts();
  return (counts?.inbox ?? 0) + (counts?.suggestions ?? 0);
};

/** Inbox: quick saves and suggestions waiting for review. Only there while something waits. */
function InboxLink({ className }: { className?: string }) {
  const n = useInboxCount();
  if (!n) return null;
  return (
    <Link
      href="/?review=needs"
      aria-label={`Inbox, ${n} waiting`}
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full text-ink-secondary transition-colors duration-(--t-fast) hover:bg-selected hover:text-ink [&_svg]:size-[18px]",
        focus,
        className,
      )}
    >
      <Inbox aria-hidden />
      <span className="absolute -top-0.5 -right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-inverse px-1 text-[12px] leading-none font-medium text-on-inverse tabular-nums">
        {n}
      </span>
    </Link>
  );
}

/** ⋯: Inbox, collections, then the utilities (Settings, Trash). */
function MoreMenu({ onNewCollection }: { onNewCollection: () => void }) {
  const router = useRouter();
  const { data: counts } = useCounts();
  const { data: collections = [] } = useCollections();
  const inbox = useInboxCount();
  const count = "ml-auto font-mono text-[12px] text-ink-muted tabular-nums";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`More: inbox${inbox ? `, ${inbox} waiting` : ""}, collections, settings, trash`}
          className="relative max-lg:size-11"
        >
          <Ellipsis />
          {!!inbox && (
            <span aria-hidden className="absolute top-1.5 right-1.5 size-2 rounded-full bg-inverse lg:hidden" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-[232px]">
        <DropdownMenuItem onSelect={() => router.push("/?review=needs")}>
          <Inbox /> Inbox
          {!!inbox && <span className={count}>{inbox}</span>}
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Folder /> Collections
            <span className={count}>{collections.length}</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="max-h-[60vh] w-64 overflow-y-auto">
            {collections.length === 0 && (
              <DropdownMenuLabel className="font-normal text-ink-muted">Group resources for a task.</DropdownMenuLabel>
            )}
            {collections.map((c) => (
              <DropdownMenuItem key={c.id} onSelect={() => router.push(`/collections/${c.id}`)}>
                <span className="truncate">{c.name}</span>
                <span className={count}>{c.count}</span>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setTimeout(onNewCollection, 0)}>
              <FolderPlus /> New collection…
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push("/settings")}>
          <Settings /> Settings
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => router.push("/trash")}>
          <Trash2 /> Trash
          {!!counts?.trash && <span className={count}>{counts.trash}</span>}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Below 1024px: the places in a bar at the bottom of the window. */
function Dock() {
  const [place, shown, press] = useShownPlace(DOCK);
  const ref = useRef<HTMLElement>(null);
  useMarker(ref, shown);
  return (
    <nav
      ref={ref}
      data-dock
      aria-label="Places"
      className="overlay-panel fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-[520px] gap-0.5 rounded-[20px] p-1.5 lg:hidden"
    >
      <span data-mark aria-hidden className={cn(marker, "rounded-[20px]")} />
      {DOCK.map((id) => {
        const { label, href, icon: Icon } = PLACES[id];
        return (
          <Link
            key={id}
            href={href}
            data-key={id}
            data-shown={shown === id || undefined}
            aria-current={place === id ? "page" : undefined}
            onClick={() => press(id)}
            className={cn(
              "relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 text-[12px] leading-4 whitespace-nowrap text-ink-secondary data-shown:text-ink [&_svg]:size-5",
              focus,
            )}
          >
            <Icon aria-hidden />
            {label}
            {id === "sessions" && <Waiting className="absolute top-0.5 left-[calc(50%+6px)] h-[18px] min-w-[18px]" />}
          </Link>
        );
      })}
    </nav>
  );
}

function NewCollectionDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const invalidate = useInvalidate();
  const [name, setName] = useState("");
  const create = async () => {
    if (!name.trim()) return;
    try {
      const c = await api<{ id: string }>("/api/collections", { method: "POST", json: { name } });
      invalidate();
      onOpenChange(false);
      setName("");
      router.push(`/collections/${c.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create collection");
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>New collection</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
          className="flex gap-2"
        >
          <Input
            autoFocus
            placeholder="Collection name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Collection name"
          />
          <Button type="submit" disabled={!name.trim()}>
            Create
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
