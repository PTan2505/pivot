// PIVOT's frame: the three islands of the header, the dock on small screens, and search. What the account may do decides
// which places it holds; the interface is the same for everyone.
import {
  ChartColumn,
  CircleUserRound,
  Ellipsis,
  FileClock,
  Inbox,
  Layers,
  LogIn,
  LogOut,
  Search,
  SquareTerminal,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { PivotWordmark } from "@/components/brand";
import { MetalLight } from "@/components/metal-light";
import { ModeSwitch } from "@/components/mode-switch";
import { marker, useMarker } from "@/components/nav-motion";
import { Button } from "@/components/ui/button";
import { Command, CommandDialog, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { matches } from "../shared/find";
import { api, said } from "./api";
import { go, read, tabHref, useHref } from "./router";
import Link from "./shim/link";
import { set, useStore } from "./store";
import { picture, plural } from "./words";

export const GUTTER = "px-4 md:px-5 lg:px-7";
export const focus =
  "outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-accent-text";
const island = "island edge-light flex h-[52px] min-w-0 items-center";
type Place = { id: string; label: string; icon: LucideIcon; href: string; badge?: number };

const LIBRARY: Place = { id: "library", label: "Library", icon: Layers, href: "/" };
const CLAUDE: Place = { id: "claude", label: "Claude Code", icon: SquareTerminal, href: "/claude" };
const NUMBERS: Place = { id: "numbers", label: "Numbers", icon: ChartColumn, href: "/numbers" };

function usePlaces(): { modes: Place[]; dock: Place[] } {
  const { me } = useStore();
  const account: Place = me
    ? { id: "account", label: "Account", icon: CircleUserRound, href: "/account" }
    : { id: "signin", label: "Sign in", icon: LogIn, href: "/signin" };
  if (me?.role !== "owner") return { modes: [LIBRARY, CLAUDE], dock: [LIBRARY, CLAUDE, account] };
  const drafts: Place = { id: "drafts", label: "Drafts", icon: Inbox, href: tabHref("drafts"), badge: me.drafts };
  return { modes: [LIBRARY, NUMBERS], dock: [LIBRARY, drafts, NUMBERS, account] };
}

/** Which place the open page belongs to. */
function useShown(places: Place[]) {
  const at = read(useHref());
  const id =
    at.page === "library"
      ? at.tab === "drafts"
        ? "drafts"
        : "library"
      : at.page === "item"
        ? "library"
        : at.page === "draft"
          ? "drafts"
          : at.page === "connect"
            ? "claude"
            : at.page;
  if (places.some((p) => p.id === id)) return id;
  return id === "drafts" ? "library" : null;
}

function Modes({ places }: { places: Place[] }) {
  const shown = useShown(places);
  const ref = useRef<HTMLElement>(null);
  useMarker(ref, shown);
  return (
    <nav ref={ref} aria-label="Main" className="relative flex gap-0.5 rounded-full bg-canvas p-[3px] max-lg:hidden">
      <span data-mark aria-hidden className={marker} />
      {places.map(({ id, label, icon: Icon, href }) => (
        <Link
          key={id}
          href={href}
          data-key={id}
          data-shown={shown === id || undefined}
          aria-current={shown === id ? "page" : undefined}
          className={cn(
            "relative flex h-[34px] items-center gap-2 rounded-full px-3.5 text-[14px] whitespace-nowrap text-ink-secondary transition-colors duration-(--t-fast) hover:text-ink data-shown:font-medium data-shown:text-ink [&_svg]:size-4",
            focus,
          )}
        >
          <Icon aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );
}

const badgeLook =
  "absolute grid h-[18px] min-w-[18px] place-items-center rounded-full bg-inverse px-1 text-[12px] leading-none font-medium text-on-inverse tabular-nums";

function Dock({ places }: { places: Place[] }) {
  const shown = useShown(places);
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
      {places.map(({ id, label, icon: Icon, href, badge }) => (
        <Link
          key={id}
          href={href}
          data-key={id}
          data-shown={shown === id || undefined}
          aria-current={shown === id ? "page" : undefined}
          className={cn(
            "relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 text-[12px] leading-4 whitespace-nowrap text-ink-secondary data-shown:text-ink [&_svg]:size-5",
            focus,
          )}
        >
          <Icon aria-hidden />
          {label}
          {!!badge && (
            <span className={cn(badgeLook, "top-0.5 left-[calc(50%+6px)]")}>
              {badge}
              <span className="sr-only"> waiting</span>
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}

function SearchPill({ className }: { className?: string }) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-keyshortcuts="/"
      onClick={() => set({ search: true })}
      className={cn(
        "gap-2.5 bg-canvas pr-3.5 pl-4.5 text-[14px] text-ink-muted transition-colors duration-(--t-fast) hover:bg-surface hover:text-ink",
        focus,
        className,
      )}
    >
      <Search className="size-4 shrink-0" aria-hidden />
      <span className="flex-1 truncate text-left">Search designs</span>
      <kbd
        aria-hidden
        className="hidden size-6 place-items-center rounded-[7px] bg-selected font-mono text-xs text-ink-secondary sm:grid [@media(pointer:coarse)]:hidden"
      >
        /
      </kbd>
    </button>
  );
}

export async function signOut() {
  try {
    await api("/api/signout", { method: "POST" });
    // a fresh page: nothing of the account stays in this one's memory
    location.assign("/");
  } catch (e) {
    toast.error("You’re still signed in", { description: said(e) });
  }
}

/** ⋯ as in PIVOT: what the account may do beyond browsing. */
function MoreMenu() {
  const { me } = useStore();
  const owner = me?.role === "owner";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={owner ? "More: drafts, users, log, account" : "More: account, sign out"}
          className="max-lg:size-11"
        >
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-[232px]">
        {owner && (
          <>
            <DropdownMenuItem onSelect={() => go(tabHref("drafts"))}>
              <Inbox /> Drafts
              {!!me.drafts && (
                <span className="ml-auto font-mono text-[12px] text-ink-muted tabular-nums">{me.drafts}</span>
              )}
            </DropdownMenuItem>
            <DropdownMenuItem className="lg:hidden" onSelect={() => go("/numbers")}>
              <ChartColumn /> Numbers
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => go("/users")}>
              <Users /> Users
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => go("/log")}>
              <FileClock /> Log
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => go("/claude")}>
              <SquareTerminal /> Claude Code
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onSelect={() => go("/account")}>
          <CircleUserRound /> Account
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { me } = useStore();
  const { modes, dock } = usePlaces();
  return (
    <div className="app flex flex-col">
      <MetalLight />
      <a
        href="#main"
        className="fixed top-[-60px] left-3 z-[60] rounded-full bg-inverse px-3.5 py-2 font-medium text-on-inverse focus:top-3"
      >
        Skip to content
      </a>
      <header className="pointer-events-none z-40 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2.5 px-3 pt-2.5 *:pointer-events-auto md:px-4 lg:sticky lg:top-0 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-x-3 lg:px-5 lg:pt-3 xl:grid-cols-[1fr_minmax(0,440px)_1fr]">
        <div className={cn(island, "gap-5 justify-self-start bar-metal px-3 min-[380px]:px-4 lg:pr-1.5 lg:pl-5")}>
          <Link
            href="/"
            aria-label="PIVOT home"
            className={cn(
              "flex h-10 shrink-0 items-center rounded-lg text-ink transition-opacity duration-(--t-fast) hover:opacity-75 max-lg:h-11",
              focus,
            )}
          >
            <PivotWordmark className="h-5 lg:h-6" />
          </Link>
          <Modes places={modes} />
        </div>
        <SearchPill className={cn(island, "max-lg:order-last max-lg:col-span-2")} />
        <div className={cn(island, "justify-self-end bar-metal px-1 lg:gap-1 lg:px-2")}>
          <ModeSwitch className="h-11 w-12 min-[380px]:w-14 lg:mr-1 lg:h-9" />
          {me?.role === "owner" && !!me.drafts && (
            <Link
              href={tabHref("drafts")}
              aria-label={`Drafts, ${me.drafts} waiting`}
              className={cn(
                "relative grid size-9 shrink-0 place-items-center rounded-full text-ink-secondary transition-colors duration-(--t-fast) hover:bg-selected hover:text-ink max-lg:hidden [&_svg]:size-[18px]",
                focus,
              )}
            >
              <Inbox aria-hidden />
              <span className={cn(badgeLook, "-top-0.5 -right-0.5")}>{me.drafts}</span>
            </Link>
          )}
          {me ? (
            <MoreMenu />
          ) : (
            <Button variant="secondary" className="mr-0.5 max-lg:h-11" onClick={() => go("/signin")}>
              Sign in
            </Button>
          )}
        </div>
      </header>
      <Dock places={dock} />
      <main
        id="main"
        tabIndex={-1}
        className="flex flex-1 flex-col pt-2 outline-none max-lg:pb-[calc(84px+env(safe-area-inset-bottom))]"
      >
        {children}
      </main>
    </div>
  );
}

/** Search over the published designs, PIVOT's own palette. `/` opens it. */
export function SearchDialog() {
  const { search, items } = useStore();
  const [q, setQ] = useState("");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (
        e.key !== "/" ||
        el.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) ||
        document.querySelector('[role="dialog"],[role="menu"],[role="alertdialog"]')
      )
        return;
      e.preventDefault();
      set({ search: true });
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  return (
    <CommandDialog
      open={search}
      onOpenChange={(o) => {
        set({ search: o });
        if (o) setQ("");
      }}
      title="Search designs"
      description="Find a design by name, kind or style"
    >
      <Command shouldFilter={false}>
        <CommandInput placeholder="Search designs" value={q} onValueChange={setQ} />
        <CommandList>
          <CommandEmpty>Nothing matches.</CommandEmpty>
          {items
            .filter((i) => matches(i, q))
            .map((i) => (
              <CommandItem
                key={i.slug}
                value={i.slug}
                onSelect={() => {
                  set({ search: false });
                  go(`/d/${i.slug}`);
                }}
              >
                <img src={picture(i)} alt="" className="h-9 w-14 rounded-md object-cover object-top" />
                <span className="min-w-0 flex-1 truncate">{i.name}</span>
                <span className="shrink-0 text-[13px] text-ink-muted tabular-nums">
                  {i.kind}, {plural(i.copies, "copy", "copies")}
                </span>
              </CommandItem>
            ))}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
