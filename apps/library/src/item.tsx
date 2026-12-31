import {
  ArrowLeft,
  Bot,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Ellipsis,
  EyeOff,
  FileCode,
  Fingerprint,
  Pencil,
  SquareTerminal,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Working } from "@/components/brand";
import { Fold } from "@/components/fold";
import { LibraryStage } from "@/components/library-stage";
import { fieldsReady, LibraryFieldsForm, type CardFields } from "@/components/library-draft";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { Card, ItemDetail, Way } from "../shared/api";
import { api, Failed, said } from "./api";
import { CARDS, Empty, Foot, ItemCard } from "./library";
import { confirmed, owner, passkeySaid } from "./owner-api";
import { back, go } from "./router";
import { focus } from "./shell";
import { boot, copy, get, refresh, set, useStore } from "./store";
import { day, picture, plural } from "./words";

export const TITLE =
  "mt-3 text-[30px] leading-[1.1] font-medium tracking-[-0.03em] text-balance break-words text-ink xl:text-[40px] xl:leading-[1.05]";

export function BackLink({ children, to }: { children: ReactNode; to: string }) {
  return (
    <button
      type="button"
      onClick={() => back(to)}
      className={cn(
        "flex min-h-9 min-w-0 items-center gap-2 rounded-full pr-2 text-[14px] text-ink-muted transition-colors duration-(--t-fast) hover:text-ink max-lg:min-h-11",
        focus,
      )}
    >
      <ArrowLeft className="size-4 shrink-0" aria-hidden />
      <span className="truncate">{children}</span>
    </button>
  );
}

function MenuItem({
  icon: Icon,
  label,
  note,
  onSelect,
}: {
  icon: typeof Copy;
  label: string;
  note: string;
  onSelect: () => void;
}) {
  return (
    <DropdownMenuItem onSelect={onSelect} className="items-start gap-3 py-2">
      <Icon className="mt-0.5" />
      <span className="min-w-0">
        <span className="block">{label}</span>
        <span className="block text-xs text-ink-muted">{note}</span>
      </span>
    </DropdownMenuItem>
  );
}

/** The app's Copy button: the prompt is the key, the other ways are behind its chevron. */
function CopyKey({ item, files }: { item: Card; files?: number }) {
  const { copied, copying } = useStore();
  const done = copied === item.slug;
  const busy = copying === item.slug;
  const by = (w: Way) => () => copy(item, w);
  const many = files ? `${plural(files, "file")}, ` : "";
  return (
    <div className="flex split-button max-sm:w-full">
      <Button
        className="min-w-[148px] flex-1 rounded-r-none pr-3.5 max-sm:h-11"
        aria-disabled={busy || undefined}
        onClick={by("prompt")}
      >
        {done ? <Check /> : busy ? <Working /> : <Bot />} {done ? "Copied" : busy ? "Copying" : "Copy prompt"}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label="More ways to copy"
            className="w-9 rounded-l-none border-l border-on-inverse/25 p-0 max-sm:h-11 max-sm:w-11"
          >
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={8}
          collisionPadding={16}
          className="w-[min(19rem,calc(100vw-2rem))]"
        >
          <MenuItem
            icon={SquareTerminal}
            label="Copy command"
            note="Makes a folder of its own, ready to run"
            onSelect={by("command")}
          />
          {item.kind === "Component" && (
            <MenuItem icon={FileCode} label="Copy code" note="To paste in your project by hand" onSelect={by("code")} />
          )}
          <MenuItem icon={Download} label="Download zip" note={`${many}with the licence`} onSelect={by("zip")} />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function Swatches({ colours }: { colours: string[] }) {
  return (
    <div className="flex gap-1.5" role="img" aria-label={`Its colours: ${colours.join(", ")}`}>
      {colours.map((c) => (
        <span key={c} className="size-7 rounded-full inset-ring inset-ring-edge/40" style={{ background: c }} />
      ))}
    </div>
  );
}
const Facts = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="grid gap-2 text-[14px]">
    {rows.map(([k, v]) => (
      <div key={k} className="grid grid-cols-[84px_minmax(0,1fr)] gap-3">
        <dt className="text-ink-muted">{k}</dt>
        <dd className="min-w-0 text-ink-secondary">{v}</dd>
      </div>
    ))}
  </dl>
);

/** Reads a design's details, unless the page came with them. */
function useDetail(slug: string) {
  const { details } = useStore();
  const [wrong, setWrong] = useState<{ slug: string; status: number; said: string } | null>(null);
  const [run, setRun] = useState(0);
  const have = details[slug];
  useEffect(() => {
    if (have) return;
    let on = true;
    api<ItemDetail>(`/api/items/${encodeURIComponent(slug)}`).then(
      (d) => set({ details: { ...get().details, [slug]: d } }),
      (e) => on && setWrong({ slug, status: e instanceof Failed ? e.status : 0, said: said(e) }),
    );
    return () => {
      on = false;
    };
  }, [slug, have, run]);
  return {
    detail: have,
    wrong: !have && wrong?.slug === slug ? wrong : null,
    again: () => {
      setWrong(null);
      setRun(run + 1);
    },
  };
}

export function Missing({ name, withdrawn }: { name?: string; withdrawn?: boolean }) {
  return (
    <Empty
      className="flex-1"
      title={withdrawn ? `${name || "This design"} was withdrawn` : "There is nothing here"}
      body={
        withdrawn
          ? "If you copied it, your copy is still yours."
          : "The address may be old, or a letter is missing from it."
      }
    >
      <Button variant="secondary" className="max-lg:h-11" onClick={() => go("/")}>
        See the library
      </Button>
    </Empty>
  );
}

export function ItemPage({ slug }: { slug: string }) {
  const { items, me } = useStore();
  const { detail, wrong, again } = useDetail(slug);
  const item: Card | undefined = detail ?? items.find((i) => i.slug === slug);
  const [edit, setEdit] = useState<CardFields | null>(null);
  const [ask, setAsk] = useState<"withdraw" | "restore" | null>(null);
  const [saving, setSaving] = useState(false);
  if (wrong && wrong.status !== 404 && wrong.status !== 410)
    return (
      <Empty className="flex-1" title="It didn’t load" body={wrong.said}>
        <Button variant="secondary" className="max-lg:h-11" onClick={again}>
          Try again
        </Button>
      </Empty>
    );
  if (wrong) return <Missing name={boot.missing?.name || item?.name} withdrawn={wrong.status === 410} />;
  if (!item)
    return (
      <p className="grid flex-1 place-items-center text-ink-muted">
        <Working className="size-6" label="Loading" />
      </p>
    );
  const gone = !!item.withdrawn;
  const isOwner = me?.role === "owner";
  const at = items.findIndex((i) => i.slug === slug);
  const order = [...items].sort((a, b) => b.copies - a.copies || a.name.localeCompare(b.name));
  const near = (by: number) => {
    const i = order.findIndex((x) => x.slug === slug);
    return order[(i + by + order.length) % order.length];
  };
  const more = order
    .filter((i) => i.slug !== slug)
    .sort((a, b) => Number(b.kind === item.kind) - Number(a.kind === item.kind) || b.copies - a.copies)
    .slice(0, 4);
  const save = async () => {
    setSaving(true);
    try {
      await owner(`/api/admin/items/${slug}`, { method: "PATCH", body: edit });
      await refresh();
      setEdit(null);
      toast.success("Saved");
    } catch (e) {
      toast.error("Not saved", { description: said(e) });
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 px-4 pt-3 pb-16 md:px-5 lg:px-7">
        <div className="grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(240px,1fr)_minmax(0,3fr)] lg:grid-rows-[auto_1fr]">
          <header className="min-w-0">
            <div className="flex items-center gap-1.5">
              <BackLink to="/">Library</BackLink>
              <span className="ml-auto" />
              {at >= 0 &&
                order.length > 1 &&
                (
                  [
                    [-1, "Previous design", ChevronLeft],
                    [1, "Next design", ChevronRight],
                  ] as const
                ).map(([by, label, Icon]) => (
                  <Button
                    key={label}
                    size="icon-sm"
                    variant="secondary"
                    aria-label={label}
                    className="max-lg:size-11"
                    // from design to design is one step back to where the person came from
                    onClick={() => go(`/d/${near(by).slug}`, { replace: true })}
                  >
                    <Icon />
                  </Button>
                ))}
            </div>
            <h1 className={TITLE}>{item.name}</h1>
            <p className="mt-3 text-[15px] leading-[1.5] text-ink-secondary">{item.description}</p>
            <p className="mt-2.5 text-[14px] text-ink-muted tabular-nums">
              {gone ? "Withdrawn. New copies are off." : `${item.kind}, ${plural(item.copies, "copy", "copies")}`}
            </p>
            <div className="mt-4 flex items-center gap-1.5">
              {!gone ? (
                <CopyKey item={item} files={detail?.files} />
              ) : (
                isOwner && (
                  <Button className="max-lg:h-11" onClick={() => setAsk("restore")}>
                    Publish again…
                  </Button>
                )
              )}
              {isOwner && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label="More actions" className="max-lg:size-11">
                      <Ellipsis />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="min-w-56">
                    <DropdownMenuItem
                      onSelect={() =>
                        setEdit({
                          name: item.name,
                          description: item.description,
                          type: item.type,
                          colour: item.colour,
                          styles: item.styles,
                        })
                      }
                    >
                      <Pencil /> Edit name and filters
                    </DropdownMenuItem>
                    {!gone && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => setAsk("withdraw")}>
                          <EyeOff /> Withdraw
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </header>
          <div className="min-w-0 space-y-3 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <LibraryStage
              of={{
                id: slug,
                name: item.name,
                kind: item.kind,
                shot: (w) => picture(item, w),
                preview: detail?.preview ?? null,
              }}
            />
          </div>
          <div className="min-w-0 lg:mt-2">
            {(!detail || detail.areas.length > 0) && (
              <Fold
                title={item.kind === "Component" ? "States" : item.kind === "Kit" ? "Parts" : "Pages"}
                summary={detail?.areas.length}
                defaultOpen
                line
              >
                {detail ? (
                  <ul className="grid gap-1.5 text-[14px] text-ink-secondary">
                    {detail.areas.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                ) : (
                  <Skeleton className="h-24 w-2/3 rounded-lg" />
                )}
              </Fold>
            )}
            <Fold title="Details" summary={`Version ${item.version}`} line>
              <Facts
                rows={[
                  ["Updated", day(item.updated)],
                  ...(detail?.madeWith.length
                    ? ([["Made with", detail.madeWith.join(", ")]] as [string, ReactNode][])
                    : []),
                  ["Type", item.type],
                  ["Style", item.styles.join(", ")],
                  ...(detail?.swatches.length
                    ? ([["Colours", <Swatches key="s" colours={detail.swatches} />]] as [string, ReactNode][])
                    : []),
                ]}
              />
            </Fold>
            <Fold title="Licence" summary="Free to use" line>
              <p className="text-[14px] leading-[1.55] text-ink-secondary">
                Use it in your own work and your clients’. Don’t resell it or pass it on as a design.
              </p>
            </Fold>
          </div>
        </div>
        {more.length > 0 && (
          <section aria-label="More like this" className="mt-12">
            <h2 className="mb-4 text-[18px] leading-6 font-medium text-ink">More like this</h2>
            <div className={cn(CARDS, "max-xl:*:nth-4:hidden max-lg:*:nth-4:block")}>
              {more.map((i) => (
                <ItemCard key={i.slug} item={i} />
              ))}
            </div>
          </section>
        )}
      </div>
      <Foot />
      <MoveDialog slug={slug} name={item.name} copies={item.copies} ask={ask} onClose={() => setAsk(null)} />
      <Dialog open={!!edit} onOpenChange={(o) => !o && !saving && setEdit(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit name and filters</DialogTitle>
            <DialogDescription>The files and the prompt stay as they were published.</DialogDescription>
          </DialogHeader>
          {edit && <LibraryFieldsForm value={edit} onChange={setEdit} />}
          <DialogFooter>
            <Button variant="secondary" disabled={saving} onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button disabled={!edit || !fieldsReady(edit) || saving} onClick={() => void save()}>
              {saving && <Working />} Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Takes a design out of the library, or puts it back. Both need the passkey, and the dialog waits for it. */
function MoveDialog({
  slug,
  name,
  copies,
  ask,
  onClose,
}: {
  slug: string;
  name: string;
  copies: number;
  ask: "withdraw" | "restore" | null;
  onClose: () => void;
}) {
  const [last, setLast] = useState<"withdraw" | "restore">("withdraw");
  if (ask && ask !== last) setLast(ask);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const out = last === "withdraw";
  const move = async () => {
    setBusy(true);
    setWrong(null);
    try {
      if (!(await confirmed(last, slug, `/api/admin/items/${slug}/${last}`))) return;
      await refresh();
      onClose();
      toast.success(out ? `${name} is withdrawn` : `${name} is back in the library`);
    } catch (e) {
      setWrong(passkeySaid(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <AlertDialog
      open={!!ask}
      onOpenChange={(o) => {
        if (o || busy) return;
        setWrong(null);
        onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{out ? `Withdraw ${name}?` : `Publish ${name} again?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {out
              ? `It leaves the library now and nobody can copy it. ${copies > 0 ? (copies === 1 ? "The one copy made so far stays with its owner." : `The ${plural(copies, "copy", "copies")} people already have stay with them.`) : "Nobody has copied it yet."}`
              : "Everyone can see it. People with an account can copy it."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {wrong && (
          <p role="alert" className="text-[14px] text-danger">
            {wrong}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{out ? "Keep it" : "Cancel"}</AlertDialogCancel>
          <Button variant={out ? "destructive" : "default"} disabled={busy} onClick={() => void move()}>
            {busy ? <Working /> : <Fingerprint />}{" "}
            {busy ? "Waiting for your passkey" : out ? "Withdraw" : "Publish again"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
