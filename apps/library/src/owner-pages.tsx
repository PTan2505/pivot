import { ArrowRight, Ellipsis, Fingerprint, Search, ShieldBan, ShieldCheck, X } from "lucide-react";
import { useDeferredValue, useEffect, useState } from "react";
import { toast } from "sonner";
import { charts } from "virtual:charts";
import { Working } from "@/components/brand";
import { Pill } from "@/components/preview-widths";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { LogLine, LogWhat, Numbers, People, Person, Way } from "../shared/api";
import { Empty } from "./library";
import { confirmed, Locked, owner, passkeySaid, useOwner } from "./owner-api";
import { PageFrame, Panel, plate } from "./pages";
import { go } from "./router";
import { focus } from "./shell";
import Link from "./shim/link";
import { day, dayName, nf, percents, picture, plural, time, when, WAYS } from "./words";

// ---- numbers ------------------------------------------------------------------------------------------------------------------------

type Span = "weeks" | "days";
const SPANS: Record<Span, { label: string; points: number; each: number; now: string; before: string }> = {
  weeks: { label: "12 weeks", points: 12, each: 7, now: "in the last 7 days", before: "the 7 days before" },
  days: { label: "14 days", points: 14, each: 1, now: "today", before: "yesterday" },
};

/** Copies per week or per day, oldest first. */
function series(n: Numbers, span: Span, item: string | null) {
  const { points, each } = SPANS[span];
  const out = Array<number>(points).fill(0);
  for (const r of n.rows) {
    const at = points - 1 - Math.floor(r.day / each);
    if (at >= 0 && (!item || r.item === item)) out[at] += r.n;
  }
  return out;
}
function labels(span: Span) {
  const { points, each } = SPANS[span];
  let month = -1;
  return Array.from({ length: points }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - ((points - i) * each - 1));
    const first = d.getMonth() !== month;
    month = d.getMonth();
    return first ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : String(d.getDate());
  });
}
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const Chart = ({ html, className }: { html: string; className?: string }) => (
  <div data-charts="soft" className={className} dangerouslySetInnerHTML={{ __html: html }} />
);

export function NumbersPage() {
  const [span, setSpan] = useState<Span>("weeks");
  const got = useOwner<Numbers>(`/api/admin/numbers?tz=${new Date().getTimezoneOffset()}`);
  return (
    <PageFrame
      title="Numbers"
      wide
      action={
        got.data && (
          <div role="group" aria-label="Period" className="flex w-fit gap-0.5 rounded-full bg-surface p-0.5">
            {(Object.keys(SPANS) as Span[]).map((k) => (
              <Pill
                key={k}
                active={span === k}
                aria-pressed={span === k}
                onClick={() => setSpan(k)}
                className="max-lg:h-11"
              >
                {SPANS[k].label}
              </Pill>
            ))}
          </div>
        )
      }
    >
      <Locked of={got}>{(n) => <Figures n={n} span={span} />}</Locked>
    </PageFrame>
  );
}

function Figures({ n, span }: { n: Numbers; span: Span }) {
  const [sel, setSel] = useState<string | null>(null);
  const { points, each, now, before } = SPANS[span];
  const v = series(n, span, sel);
  const total = sum(v);
  const name = n.items.find((i) => i.slug === sel)?.name ?? null;
  const top = n.items
    .map((i) => ({ i, n: sum(series(n, span, i.slug)) }))
    .sort((a, b) => b.n - a.n || a.i.name.localeCompare(b.i.name));
  const inSpan = n.rows.filter((r) => r.day < points * each && (!sel || r.item === sel));
  const ways = (Object.keys(WAYS) as Way[])
    .map((way) => ({ way, n: sum(inSpan.filter((r) => r.way === way).map((r) => r.n)) }))
    .filter((w) => w.n > 0)
    .sort((a, b) => b.n - a.n);
  const [was, last] = v.slice(-2);
  const than =
    last === was
      ? `the same as ${before}`
      : `${nf(Math.abs(last - was))} ${last > was ? "more" : "fewer"} than ${before}`;
  const people = n.people.find((p) => p.item === (sel ?? ""))?.[span] ?? 0;
  const card = "edge-light rounded-2xl plate p-5";
  const h = "text-[15px] font-medium text-ink";
  const fade = "motion-safe:animate-in motion-safe:duration-(--t-slow) motion-safe:fade-in";
  const beside: [string, number][] = [
    ["People who copied", people],
    ...(sel ? [] : ([["New accounts", n.joined[span]]] as [string, number][])),
  ];
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className={cn(card, ways.length ? "lg:col-span-2" : "lg:col-span-3")} aria-label="Copies">
          <div className="mb-5 flex flex-wrap items-end gap-x-10 gap-y-4">
            <div className="min-w-0">
              <div className="flex min-h-8 items-center gap-2">
                <h2 className={cn(h, "truncate")}>{name ? `Copies of ${name}` : "Copies"}</h2>
                {sel && (
                  <Button size="sm" variant="secondary" className="max-lg:h-11" onClick={() => setSel(null)}>
                    <X /> All designs
                  </Button>
                )}
              </div>
              <p className="mt-1 text-[40px] leading-none font-medium tracking-[-0.03em] tabular-nums">{nf(total)}</p>
              <p className="mt-2 text-[14px] text-ink-secondary tabular-nums">
                {nf(last)} {now}, {than}
              </p>
              {!sel && n.gone[span] > 0 && (
                <p className="text-[13px] text-ink-muted">
                  {plural(n.gone[span], "copy", "copies")} by accounts deleted since
                </p>
              )}
            </div>
            {beside.map(([l, x]) => (
              <div key={l} className="pb-0.5">
                <p className="text-[20px] leading-6 font-medium tabular-nums">{nf(x)}</p>
                <p className="text-[13px] text-ink-muted">{l}</p>
              </div>
            ))}
          </div>
          <p aria-hidden className="mb-2 text-[13px] text-ink-muted">
            {span === "weeks" ? "Each week, by its first day" : "Each day"}
          </p>
          <Chart
            key={span + sel}
            html={charts.columns({
              title: span === "weeks" ? "How many copies each week?" : "How many copies each day?",
              labels: labels(span),
              series: [{ name: "Copies", values: v }],
              mark: v.length - 1,
              height: 230,
            })}
            className={fade}
          />
        </section>
        {ways.length > 0 && (
          <section className={card} aria-label="How people copy">
            <h2 className={cn(h, "mb-5 leading-8")}>How they copy{name ? " it" : ""}</h2>
            <Chart
              key={span + sel}
              html={charts.pie({
                title: "How do people copy?",
                slices: ways.map((w) => ({ name: WAYS[w.way], value: w.n })),
                middle: [`${percents(ways.map((w) => w.n))[0]}%`, WAYS[ways[0].way].toLowerCase()],
                mark: 0,
              })}
              className={fade}
            />
          </section>
        )}
      </div>
      {top.length > 0 && (
        <Panel title="By design" note="Pick one to see its own copies above.">
          <ul className="edge-light rounded-2xl plate px-2 py-1">
            {top.map(({ i, n: copies }) => (
              <li key={i.slug} className="flex items-center gap-1 border-b border-divider py-1 last:border-0">
                <button
                  type="button"
                  aria-pressed={sel === i.slug}
                  onClick={() => setSel(sel === i.slug ? null : i.slug)}
                  className={cn(
                    "grid min-w-0 flex-1 grid-cols-[48px_minmax(0,1fr)_56px] items-center gap-3 rounded-xl px-2 py-1.5 text-left text-[14px] transition-colors duration-(--t-fast) hover:bg-selected/60 aria-pressed:bg-selected max-lg:min-h-11 md:grid-cols-[48px_240px_minmax(0,1fr)_56px]",
                    focus,
                  )}
                >
                  <img src={picture(i)} alt="" className="h-[30px] w-12 rounded-md object-cover object-top" />
                  <span className="truncate font-medium">{i.name}</span>
                  <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-canvas max-md:hidden">
                    <span
                      className="block h-full rounded-full bg-ink-muted transition-[width] duration-(--t-travel) ease-(--ease-move)"
                      style={{ width: `${top[0].n ? (copies / top[0].n) * 100 : 0}%` }}
                    />
                  </span>
                  <span className="text-right tabular-nums">{nf(copies)}</span>
                </button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Open ${i.name}`}
                  className="max-lg:size-11"
                  onClick={() => go(`/d/${i.slug}`)}
                >
                  <ArrowRight />
                </Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

// ---- users ----------------------------------------------------------------------------------------------------------------------------

export function UsersPage() {
  const [q, setQ] = useState("");
  const [only, setOnly] = useState(false);
  const words = useDeferredValue(useSettled(q.trim(), 200));
  const [more, setMore] = useState<Person[]>([]);
  const query = new URLSearchParams({ q: words, blocked: only ? "1" : "" });
  const got = useOwner<People>(`/api/admin/people?${query}`);
  // while the next answer is on its way the last one stays
  const [kept, setKept] = useState<People | null>(null);
  if (got.data && got.data !== kept) {
    setKept(got.data);
    setMore([]);
  }
  return (
    <PageFrame title="Users" wide>
      <Locked of={{ ...got, data: got.data ?? kept }}>
        {(d) => (
          <Table
            d={{ ...d, people: [...d.people, ...more] }}
            q={q}
            setQ={setQ}
            only={only}
            setOnly={setOnly}
            again={got.again}
            onMore={(p) => setMore((was) => [...was, ...p])}
            query={query}
          />
        )}
      </Locked>
    </PageFrame>
  );
}
/** The value once it has stopped changing for `ms`. */
function useSettled<T>(value: T, ms: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

function Table({
  d,
  q,
  setQ,
  only,
  setOnly,
  again,
  onMore,
  query,
}: {
  d: People;
  q: string;
  setQ: (q: string) => void;
  only: boolean;
  setOnly: (o: boolean) => void;
  again: () => void;
  onMore: (p: Person[]) => void;
  query: URLSearchParams;
}) {
  const [ask, setAsk] = useState<Person | null>(null);
  const cols =
    "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 md:grid-cols-[minmax(0,3fr)_minmax(0,1.3fr)_minmax(0,0.8fr)_minmax(0,1.6fr)_40px] md:gap-x-8";
  const show = async () => {
    try {
      onMore((await owner<People>(`/api/admin/people?${query}&skip=${d.people.length}`)).people);
    } catch (e) {
      toast.error("The rest didn’t load", { description: passkeySaid(e) });
    }
  };
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-80">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
            aria-hidden
          />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name or email"
            aria-label="Find a person"
            className="rounded-full pl-10 max-lg:h-11"
          />
        </div>
        <Button
          variant="secondary"
          aria-pressed={only}
          onClick={() => setOnly(!only)}
          className={cn("max-lg:h-11", only && "bg-inverse text-on-inverse hover:bg-inverse")}
        >
          Blocked <span className="tabular-nums opacity-75">{d.blocked}</span>
        </Button>
        <p className="ml-auto text-[14px] text-ink-muted tabular-nums" aria-live="polite">
          {q || only ? `${nf(d.found)} found` : `${plural(d.total, "account")}, last seen first`}
        </p>
      </div>
      {d.people.length ? (
        <div role="table" aria-label="People" className={plate}>
          <div
            role="row"
            className={cn(cols, "border-b border-divider py-2.5 text-[13px] text-ink-muted max-md:hidden")}
          >
            <span role="columnheader">Person</span>
            <span role="columnheader">Joined</span>
            <span role="columnheader" className="text-right">
              Copies
            </span>
            <span role="columnheader">Last copy</span>
            <span role="columnheader">
              <span className="sr-only">Actions</span>
            </span>
          </div>
          {d.people.map((p) => (
            <div role="row" key={p.id} className={cn(cols, "border-b border-divider py-2.5 text-[14px] last:border-0")}>
              <div role="cell" className="min-w-0">
                <p className="flex items-center gap-2 font-medium">
                  <span className="truncate">{p.name}</span>
                  {p.blocked && (
                    <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-full bg-selected px-2 text-[12px] font-medium text-danger">
                      <ShieldBan className="size-3" aria-hidden />
                      Blocked
                    </span>
                  )}
                </p>
                <p className="truncate text-[13px] text-ink-muted">
                  {p.email || "No email shared"}
                  <span className="md:hidden">, {plural(p.copies, "copy", "copies")}</span>
                </p>
              </div>
              <span role="cell" className="text-ink-secondary max-md:hidden">
                {day(p.joined)}
              </span>
              <span role="cell" className="text-right tabular-nums max-md:hidden">
                {nf(p.copies)}
              </span>
              <span role="cell" className="text-ink-secondary max-md:hidden">
                {p.lastCopy ? when(p.lastCopy) : "Never"}
              </span>
              <span role="cell">
                {!p.owner && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Actions for ${p.name}`}
                        className="max-lg:size-11"
                      >
                        <Ellipsis />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem variant={p.blocked ? "default" : "destructive"} onSelect={() => setAsk(p)}>
                        {p.blocked ? <ShieldCheck /> : <ShieldBan />} {p.blocked ? "Unblock" : "Block"}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <Empty
          className="py-16"
          title={q ? `Nobody matches “${q}”` : only ? "Nobody is blocked" : "Nobody has an account yet"}
          body={
            q
              ? "Try part of the name or the email."
              : only
                ? "People you block are listed here."
                : "They appear here once they sign in."
          }
        >
          {(q || only) && (
            <Button
              variant="secondary"
              className="max-lg:h-11"
              onClick={() => {
                setQ("");
                setOnly(false);
              }}
            >
              Show everyone
            </Button>
          )}
        </Empty>
      )}
      {d.found > d.people.length && (
        <div className="mt-4 grid place-items-center">
          <Button variant="secondary" className="max-lg:h-11" onClick={() => void show()}>
            Show more
          </Button>
        </div>
      )}
      <BlockDialog person={ask} onClose={() => setAsk(null)} onDone={again} />
    </div>
  );
}

function BlockDialog({ person, onClose, onDone }: { person: Person | null; onClose: () => void; onDone: () => void }) {
  const [last, setLast] = useState(person);
  if (person && person !== last) setLast(person);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  if (!last) return null;
  const action = last.blocked ? "unblock" : "block";
  const go = async () => {
    setBusy(true);
    setWrong(null);
    try {
      if (!(await confirmed(action, last.id, `/api/admin/people/${last.id}/${action}`))) return;
      onClose();
      onDone();
      toast.success(`${last.name} is ${action}ed`);
    } catch (e) {
      setWrong(passkeySaid(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <AlertDialog
      open={!!person}
      onOpenChange={(o) => {
        if (o || busy) return;
        setWrong(null);
        onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {last.blocked ? "Unblock" : "Block"} {last.name}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            {last.blocked
              ? "They can copy again, here and in Claude Code."
              : "They can still look. They can’t copy, here or in Claude Code, until you unblock them."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {wrong && (
          <p role="alert" className="text-[14px] text-danger">
            {wrong}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <Button variant={last.blocked ? "default" : "destructive"} disabled={busy} onClick={() => void go()}>
            {busy ? <Working /> : <Fingerprint />}{" "}
            {busy ? "Waiting for your passkey" : last.blocked ? "Unblock" : "Block"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ---- the log ----------------------------------------------------------------------------------------------------------------------------

const WHAT: Record<LogWhat, string> = {
  draft: "Draft received",
  "draft-deleted": "Draft deleted",
  published: "Published",
  withdrawn: "Withdrew",
  restored: "Published again",
  edited: "Edited",
  blocked: "Blocked",
  unblocked: "Unblocked",
  "backup-failed": "Didn’t run",
};
export function LogPage() {
  const got = useOwner<{ log: LogLine[] }>("/api/admin/log");
  return (
    <PageFrame title="Log">
      <Locked of={got}>
        {({ log }) => {
          if (!log.length)
            return <Empty title="Nothing yet" body="What you publish, withdraw and block is written here." />;
          const days = [...new Set(log.map((l) => dayName(l.at, true)))];
          return days.map((d) => (
            <Panel key={d} title={d}>
              <ul className={plate}>
                {log
                  .filter((l) => dayName(l.at, true) === d)
                  .map((l) => {
                    const to = l.draft ? `/drafts/${l.draft}` : l.slug ? `/d/${l.slug}` : null;
                    return (
                      <li
                        key={l.id}
                        className="grid grid-cols-[48px_minmax(0,1fr)] items-baseline gap-x-4 border-b border-divider py-3 text-[14px] last:border-0 sm:grid-cols-[48px_120px_minmax(0,1fr)]"
                      >
                        <time
                          className="text-[13px] text-ink-muted tabular-nums"
                          dateTime={new Date(l.at).toISOString()}
                        >
                          {time(l.at)}
                        </time>
                        <span className="text-ink-secondary">{WHAT[l.what]}</span>
                        <span className="min-w-0 max-sm:col-start-2">
                          {to && l.name ? (
                            <Link
                              href={to}
                              className={cn(
                                "inline-flex min-h-6 items-center gap-1 rounded font-medium hover:underline max-lg:-my-2.5 max-lg:min-h-11",
                                focus,
                              )}
                            >
                              {l.name}
                              {l.draft && <ArrowRight className="size-3.5" aria-hidden />}
                            </Link>
                          ) : (
                            <span className={l.name ? "font-medium" : "text-ink-muted"}>
                              {l.name ?? "A deleted account"}
                            </span>
                          )}
                          {l.note && <span className="block text-[13px] text-ink-muted">{l.note}</span>}
                        </span>
                      </li>
                    );
                  })}
              </ul>
            </Panel>
          ));
        }}
      </Locked>
    </PageFrame>
  );
}
