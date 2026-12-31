"use client";

// Preparing one of the owner's saved designs for the public library, and sending it there (SPEC §26, design session
// a0085eb8, approved 2026-12-31): the page at /r/<id>/prepare, and the fold on the design's own page. PIVOT prepares and
// sends; publishing happens on the library's site, by its owner.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, CircleAlert, LibraryBig, RotateCcw, Send } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { LibraryDraftDTO } from "@pivot/core/library-drafts";
import type { LibrarySite, LibraryStanding } from "@pivot/core/library-send";
import { type ResourceDetailDTO } from "@pivot/core/types";
import { Working } from "@/components/brand";
import { Fold } from "@/components/fold";
import {
  fieldsReady,
  LibraryFieldsForm,
  LibrarySaved,
  LibrarySteps,
  STEP_COUNT,
  stepAt,
  type CardFields,
} from "@/components/library-draft";
import { LibraryStage } from "@/components/library-stage";
import { Pill } from "@/components/preview-widths";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { stepBackTo } from "@/lib/step-back";

const said = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

/** The design's newest draft here, followed while it is being prepared. */
function useDraft(designId: string) {
  return useQuery({
    queryKey: ["library-draft", designId],
    queryFn: async () =>
      (await api<{ drafts: LibraryDraftDTO[] }>("/api/library/drafts")).drafts.find((d) => d.designId === designId) ??
      null,
    refetchInterval: (q) => (q.state.data?.status === "preparing" ? 1000 : false),
  });
}
/** What the library holds of it. A library that doesn't answer is said on the page, not thrown. */
function useStanding(designId: string) {
  return useQuery({
    queryKey: ["library-standing", designId],
    queryFn: () =>
      api<{ site: LibrarySite; standing: LibraryStanding | null }>(`/api/library/standing?design=${designId}`),
    retry: false,
  });
}
const inLibrary = (d: LibraryDraftDTO | null | undefined, s: LibraryStanding | null | undefined) => {
  const seal = d?.manifest?.seal;
  if (!seal || !s) return null;
  return s.draft?.seal === seal ? "sent" : s.published?.seal === seal ? "published" : null;
};

/** On the design's own page: how it stands in the library, and the way there. */
export function LibraryFold({ id }: { id: string }) {
  const { data: draft } = useDraft(id);
  const { data: at, error } = useStanding(id);
  const s = at?.standing;
  const here = inLibrary(draft, s);
  const next = s?.published ? s.published.version + 1 : 1;
  const [summary, body, action] =
    draft?.status === "preparing"
      ? ["Preparing", `Step ${stepAt(draft.step) + 1} of ${STEP_COUNT}.`, "See how it goes"]
      : s?.draft
        ? ["Draft sent", `Version ${next} waits under Drafts on the site.`, "See the draft"]
        : draft?.status === "ready" && !here
          ? ["Ready to send", "Prepared here. Nobody sees it until you publish it.", "See the draft"]
          : draft?.status === "refused"
            ? ["Can’t be sent yet", "Something in it has to be put right first.", "See why"]
            : s?.withdrawn
              ? ["Withdrawn", "New copies are off. The ones people have stay with them.", `Prepare version ${next}`]
              : s?.published
                ? [`Version ${s.published.version} published`, "Everyone can see it.", `Prepare version ${next}`]
                : ["Not in it", "Share it as a design others can build from.", "Prepare for the library"];
  return (
    <Fold title="Public library" summary={summary} line>
      <p className="text-[14px] leading-[1.55] text-ink-secondary">{error ? said(error) : body}</p>
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="secondary" className="max-lg:h-11" asChild>
          <Link href={`/r/${id}/prepare`}>
            <LibraryBig /> {action}
          </Link>
        </Button>
        {s?.url && !s.withdrawn && (
          <Button size="sm" variant="ghost" className="max-lg:h-11" asChild>
            <a href={s.url} target="_blank" rel="noopener noreferrer">
              Open it there
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </Button>
        )}
      </div>
    </Fold>
  );
}

export function LibraryPrepare({ id }: { id: string }) {
  const { data: r, error } = useQuery({
    queryKey: ["resource", id],
    queryFn: () => api<ResourceDetailDTO>(`/api/resources/${id}`),
  });
  const { data: draft, isPending } = useDraft(id);
  const [starting, setStarting] = useState(false);
  const qc = useQueryClient();
  const prepare = async () => {
    setStarting(true);
    try {
      const { draft } = await api<{ draft: LibraryDraftDTO }>("/api/library/drafts", { method: "POST", json: { id } });
      qc.setQueryData(["library-draft", id], draft);
    } catch (e) {
      toast.error("It couldn’t start", { description: said(e) });
    } finally {
      setStarting(false);
    }
  };
  useEffect(() => {
    if (r) document.title = `Prepare ${r.title} · PIVOT`;
  }, [r]);
  if (error || (r && r.type !== "my_design"))
    return (
      <p role="alert" className="px-4 py-24 text-center text-ink-secondary">
        {error ? said(error) : "Only a design saved in My designs can go to the library."}
      </p>
    );
  if (!r || isPending)
    return (
      <p className="grid place-items-center py-24 text-ink-muted">
        <Working className="size-6" label="Loading" />
      </p>
    );
  return draft ? (
    <Draft key={draft.id} id={id} title={r.title} draft={draft} prepare={prepare} starting={starting} />
  ) : (
    <Page
      id={id}
      title={r.title}
      line="PIVOT makes a project of it, builds it, tries every page and checks it. That takes about a minute."
    >
      <Button disabled={starting} className="max-lg:h-11" onClick={() => void prepare()}>
        {starting ? <Working /> : <LibraryBig />} Prepare
      </Button>
      <LibrarySteps done={[]} />
    </Page>
  );
}

function Page({
  id,
  title,
  line,
  saved,
  children,
  side,
}: {
  id: string;
  title: string;
  line: string;
  /** What became of what was typed. */
  saved?: string | null;
  /** The actions, then the stage. */
  children: [React.ReactNode, React.ReactNode];
  side?: React.ReactNode;
}) {
  return (
    <div className="px-4 pt-3 pb-20 md:px-5 lg:px-7">
      <div className="grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(280px,1fr)_minmax(0,3fr)] lg:grid-rows-[auto_1fr]">
        <header className="min-w-0">
          <Link
            href={`/r/${id}`}
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && stepBackTo((url) => url.pathname === `/r/${id}`))
                e.preventDefault();
            }}
            className="flex min-h-9 min-w-0 items-center gap-2 rounded-full pr-2 text-[14px] text-ink-muted transition-colors duration-(--t-fast) hover:text-ink max-lg:min-h-11"
          >
            <ArrowLeft className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{title}</span>
          </Link>
          <h1 className="mt-3 text-[30px] leading-[1.1] font-medium tracking-[-0.03em] text-balance text-ink xl:text-[40px] xl:leading-[1.05]">
            Prepare for the library
          </h1>
          <p className="mt-3 text-[14px] text-ink-secondary">{line}</p>
          <LibrarySaved state={saved ?? null} />
          <div className="mt-4 flex flex-wrap items-center gap-1.5">{children[0]}</div>
        </header>
        <div className="min-w-0 space-y-3 lg:col-start-2 lg:row-span-2 lg:row-start-1">{children[1]}</div>
        <div className="min-w-0 lg:mt-1">{side}</div>
      </div>
    </div>
  );
}

const TABS = ["Preview", "Prompt", "Report"] as const;
type Tab = (typeof TABS)[number];

function Draft({
  id,
  title,
  draft: d,
  prepare,
  starting,
}: {
  id: string;
  title: string;
  draft: LibraryDraftDTO;
  prepare: () => Promise<void>;
  starting: boolean;
}) {
  const qc = useQueryClient();
  const { data: at, error: away } = useStanding(id);
  const [asked, setTab] = useState<Tab | null>(null);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const ready = d.status === "ready";
  const running = d.status === "preparing";
  const tab: Tab = ready ? (asked ?? "Preview") : "Report";
  const text = useText(d);
  const { fields: v, prompt } = text;
  const here = inLibrary(d, at?.standing);
  const can = ready && fieldsReady(v) && !!prompt.trim() && !!at?.site.ready;
  const send = async () => {
    setBusy(true);
    setWrong(null);
    try {
      await text.save();
      await api(`/api/library/drafts/${d.id}/send`, { method: "POST" });
      await qc.invalidateQueries({ queryKey: ["library-standing", id] });
      toast.success("Draft sent", { description: "Publish it from the library, under Drafts." });
    } catch (e) {
      setWrong(said(e));
    } finally {
      setBusy(false);
    }
  };
  const line = running
    ? `Step ${stepAt(d.step) + 1} of ${STEP_COUNT}`
    : d.status === "refused"
      ? "It can’t be sent yet."
      : here === "sent"
        ? "Sent. Nobody sees it until you publish it."
        : here === "published"
          ? "This is what the library shows now."
          : "Ready to send. Nobody sees it until you publish it.";
  const file = (name: string) => `/api/library/drafts/${d.id}/file?name=${name}`;
  const tabs = ready ? (
    <div
      role="tablist"
      aria-label="The draft"
      className="flex w-fit gap-0.5 rounded-full bg-surface p-0.5"
      onKeyDown={(e) => {
        const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!by) return;
        const next = TABS[(TABS.indexOf(tab) + by + TABS.length) % TABS.length];
        setTab(next);
        e.currentTarget.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus();
      }}
    >
      {TABS.map((t) => (
        <Pill
          key={t}
          role="tab"
          data-tab={t}
          aria-selected={t === tab}
          tabIndex={t === tab ? 0 : -1}
          active={t === tab}
          onClick={() => setTab(t)}
          className="max-lg:h-11"
        >
          {t}
          {t === "Report" && !!d.report.warnings.length && (
            <span className="text-warning tabular-nums">{d.report.warnings.length}</span>
          )}
        </Pill>
      ))}
    </div>
  ) : undefined;
  return (
    <Page
      id={id}
      title={title}
      line={line}
      saved={text.state}
      side={
        ready && (
          <Fold title="Name and filters" defaultOpen line>
            <LibraryFieldsForm value={v} onChange={text.setFields} />
          </Fold>
        )
      }
    >
      <>
        {ready && (
          <Button disabled={!can || busy || !!here} className="min-w-[132px] max-lg:h-11" onClick={() => void send()}>
            {busy ? <Working /> : here ? <Check /> : <Send />} {busy ? "Sending" : here ? "Sent" : "Send draft"}
          </Button>
        )}
        <Button
          variant="secondary"
          disabled={running || busy || starting}
          className="max-lg:h-11"
          onClick={() => void prepare()}
        >
          {starting ? <Working /> : <RotateCcw />} Prepare again
        </Button>
        {(wrong || away) && (
          <p role="alert" className="w-full pt-1 text-[14px] text-danger">
            {wrong ?? said(away)}
          </p>
        )}
        {ready && at && !at.site.ready && (
          <p className="w-full pt-1 text-[14px] text-ink-muted">
            No library is set, so it can’t be sent. Put LIBRARY_URL and LIBRARY_UPLOAD_KEY in PIVOT’s .env.
          </p>
        )}
      </>
      <LibraryStage
        of={{
          id: d.id,
          name: v.name,
          kind: d.fields.kind,
          shot: (w) => file(`${w}.webp`),
          preview: ready ? file("preview.html") : null,
        }}
        tabs={tabs}
      >
        {tab === "Prompt" ? (
          <div role="tabpanel" aria-label="Prompt" className="space-y-2">
            <p className="flex min-h-8 items-center text-[14px] text-ink-muted">
              What people paste in Claude Code. The link is made for each person when they copy.
            </p>
            <Textarea
              aria-label="Prompt"
              value={prompt}
              onChange={(e) => text.setPrompt(e.target.value)}
              className="field-sizing-fixed h-[max(420px,calc(100dvh-250px))] resize-none rounded-2xl px-5 py-4 font-mono text-[13px]"
            />
          </div>
        ) : tab === "Report" ? (
          <div role={ready ? "tabpanel" : undefined} aria-label={ready ? "Report" : undefined} className="space-y-4">
            <Notes title="It can’t be sent yet" of={d.report.refused} bad />
            <Notes title="For you to look at" of={[...d.report.warnings, ...d.report.waiting]} />
            <LibrarySteps
              done={d.report.steps}
              now={running ? d.step : undefined}
              stopped={d.status === "refused" ? d.step : undefined}
              toDecide={!!d.report.check?.errors}
            />
          </div>
        ) : undefined}
      </LibraryStage>
    </Page>
  );
}

function Notes({ title, of, bad }: { title: string; of: string[]; bad?: boolean }) {
  if (!of.length) return null;
  return (
    <div role={bad ? "alert" : undefined} className="edge-light flex gap-3 rounded-2xl plate px-4 py-3.5">
      <CircleAlert
        className={bad ? "mt-0.5 size-4 shrink-0 text-danger" : "mt-0.5 size-4 shrink-0 text-warning"}
        aria-hidden
      />
      <div className="min-w-0 text-[14px]">
        <h2 className="font-medium text-ink">{title}</h2>
        <ul className="mt-1 grid gap-1.5 break-words text-ink-secondary">
          {of.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The card and the prompt as the owner types them, kept half a second after they stop. */
function useText(d: LibraryDraftDTO) {
  const qc = useQueryClient();
  const { name, description, type, colour, styles } = d.fields;
  const [own, setOwn] = useState<{ fields?: CardFields; prompt?: string }>({});
  const stored: CardFields = { name, description, type: type ?? "", colour: colour ?? "", styles };
  const fields = own.fields ?? stored;
  const prompt = own.prompt ?? d.prompt;
  const latest = useRef(own);
  const [did, setDid] = useState(false);
  useLayoutEffect(() => {
    latest.current = own;
  }, [own]);
  const save = useCallback(async () => {
    const now = latest.current;
    if (!now.fields && now.prompt === undefined) return;
    if (now.fields && !now.fields.name.trim()) return;
    const { draft } = await api<{ draft: LibraryDraftDTO }>(`/api/library/drafts/${d.id}`, {
      method: "PATCH",
      json: {
        ...(now.fields && { ...now.fields, type: now.fields.type || null, colour: now.fields.colour || null }),
        ...(now.prompt !== undefined && { prompt: now.prompt }),
      },
    });
    qc.setQueryData(["library-draft", d.designId], draft);
    setDid(true);
    // typed on while it was being saved: that stays, and is saved next
    if (latest.current === now) setOwn({});
  }, [d.id, d.designId, qc]);
  useEffect(() => {
    if (!own.fields && own.prompt === undefined) return;
    const t = setTimeout(() => {
      save().catch((e) => toast.error("Your changes aren’t saved", { description: said(e) }));
    }, 500);
    return () => clearTimeout(t);
  }, [own, save]);
  useEffect(() => () => void save().catch(() => {}), [save]);
  const typed = !!own.fields || own.prompt !== undefined;
  return {
    fields,
    prompt,
    state: typed ? (fields.name.trim() ? "Saving" : "Not saved yet") : did ? "Saved" : null,
    save,
    setFields: (f: CardFields) => setOwn((o) => ({ ...o, fields: f })),
    setPrompt: (p: string) => setOwn((o) => ({ ...o, prompt: p })),
  };
}
