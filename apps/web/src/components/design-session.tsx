"use client";

import Link from "next/link";
import {
  AppWindow,
  ArrowLeft,
  Ban,
  Check,
  ChevronDown,
  Copy,
  Ellipsis,
  ExternalLink,
  FolderInput,
  Info,
  Maximize,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Send,
  Undo2,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { tweakLine } from "@pivot/core/mockup-tweaks";
import type {
  DesignDecisionDTO,
  DesignFeedbackDTO,
  DesignSessionDetailDTO,
  DesignSnapshotDTO,
  DesignStatus,
} from "@pivot/core/types";
import { Working } from "@/components/brand";
import { DesignCandidates } from "@/components/design-candidates";
import { MoveSessionDialog, SessionPlace } from "@/components/design-move";
import {
  ApproveDialog,
  directionOf,
  MotionNote,
  RoundNotices,
  useMockupNav,
  VersionBoards,
} from "@/components/design-mockups";
import { DESIGN_STATUS_LABEL, TurnMark, type Turn } from "@/components/design-project-bits";
import { Fold } from "@/components/fold";
import { SessionStackRows } from "@/components/session-stack-rows";
import { Markdown } from "@/components/markdown";
import { elementName, useFeedbackDrafts } from "@/components/mockup-feedback";
import { WidthSwitch, type Width } from "@/components/preview-widths";
import {
  AlertDialog,
  AlertDialogAction,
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
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { api, keys } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import { shortDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

// Exploring and Approved follow the agent's records (the first brief, a major change, your approval); you move the rest.
const NEXT_STEP: Partial<Record<DesignStatus, { to: DesignStatus; label: string }>> = {
  approved: { to: "building", label: "Start building" },
  building: { to: "done", label: "Mark done" },
};

const dateTime = (at: string) =>
  new Date(at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

type Nav = ReturnType<typeof useMockupNav>;

/** The approval that counts now, and the version it names (by id, or by its direction's words for older ones). */
function currentApproval(s: DesignSessionDetailDTO) {
  const a = s.decisions.find((d) => d.id === s.currentApprovalId && d.kind === "approval");
  const m = a
    ? a.binding
      ? s.mockups.find((x) => x.id === a.binding!.mockupId)
      : s.mockups.find((x) => a.direction === directionOf(x))
    : undefined;
  return { approval: a, mockup: m };
}

const lastRound = (s: DesignSessionDetailDTO) => Math.max(0, ...s.mockups.map((m) => m.round));
/** Notes you sent that Claude hasn't answered with a round yet. */
const unanswered = (s: DesignSessionDetailDTO) => (s.feedback ?? []).some((f) => f.status === "open");

/** Whose turn it is on a session. */
function turnOf(s: DesignSessionDetailDTO): Turn {
  if (s.status === "exploring") return s.mockups.length && !unanswered(s) ? "you" : "quiet";
  return s.status === "approved" || s.status === "done" ? s.status : "quiet";
}

/** Where the session stands, in one sentence (the session page and the full-screen drawer). */
export function statusSentence(s: DesignSessionDetailDTO) {
  switch (s.status) {
    case "exploring":
      if (!s.mockups.length) return "Waiting for the first round";
      if (unanswered(s)) return "Claude has your notes";
      return s.decisions.some((d) => d.kind === "approval")
        ? "Changed since the last approval: approve again to go on"
        : `Round ${lastRound(s)} is waiting for you`;
    case "approved": {
      const { mockup: m } = currentApproval(s);
      return m ? `Version ${m.n} approved` : "Approved";
    }
    case "building":
      return "Being built";
    case "done":
      return "Built and checked";
    case "abandoned":
      return "Stopped";
  }
}

/** What happens next, under the status. */
function nextWords(s: DesignSessionDetailDTO) {
  const { mockup: m } = currentApproval(s);
  switch (s.status) {
    case "exploring":
      if (!s.mockups.length)
        return s.candidates?.length && !s.candidates.some((c) => c.selected)
          ? "Tell Claude Code which reference numbers to use. Its mockups show up here."
          : "Claude’s mockups show up here as soon as they are saved.";
      if (unanswered(s)) return "Claude is working on the next round. You can still approve a version, or add notes.";
      return s.rounds?.find((r) => r.round === lastRound(s))?.addressesFeedback.length
        ? "Claude answered your notes. Approve a version, or write what should change."
        : "Approve a version, or write what should change.";
    case "approved":
      return "A Claude Code session waiting on this starts building it.";
    case "building":
      return m ? `Claude is building version ${m.n}, “${m.title}”.` : "Claude is building the approved direction.";
    case "done":
      return m ? `Version ${m.n}, “${m.title}”, is built.` : "The approved direction is built.";
    case "abandoned":
      return "Kept for reference. Restore it from the menu to go on.";
  }
}

/** Notes for the next round as a whole. Notes on one version, or on a spot of it, are written in full screen. */
function NotesForm({ session: s, nav }: { session: DesignSessionDetailDTO; nav: Nav }) {
  const qc = useQueryClient();
  const { latest, current } = nav;
  const drafts = useFeedbackDrafts(s.id);
  const key = `round-${latest}`;
  const text = drafts.get(key).text;
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const tweaks = current?.tweaks?.length ?? 0;
  const send = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      await api(`/api/design/sessions/${s.id}/feedback`, {
        method: "POST",
        json: { round: latest, mockupId: null, text: text.trim() },
      });
      drafts.clear(key);
      setSent(true);
      await qc.invalidateQueries({ queryKey: ["design-session", s.id] });
      void qc.invalidateQueries({ queryKey: ["design-sessions"] });
      void qc.invalidateQueries({ queryKey: keys.counts });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send your notes");
    } finally {
      setSending(false);
    }
  };
  return (
    <form
      className="space-y-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <Textarea
        aria-label={`Notes for round ${latest + 1}`}
        placeholder={`What should change in round ${latest + 1}?`}
        rows={3}
        maxLength={5000}
        value={text}
        onChange={(e) => {
          setSent(false);
          drafts.update(key, (d) => ({ ...d, scope: "round", text: e.target.value }));
        }}
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button
          type="submit"
          variant="secondary"
          disabled={!text.trim() || sending}
          className="[@media(pointer:coarse)]:h-11"
        >
          {sending ? <Working /> : <Send />} Send notes
        </Button>
        <span role="status" className="text-[13px] text-ink-muted">
          {sent && !text ? "Sent to Claude" : ""}
        </span>
      </div>
      {tweaks > 0 && (
        // these frames run nothing: the version's values are adjusted in the full-screen view
        <Link href={fullScreenHref(s, nav)} className="inline-block rounded-sm py-0.5 text-[13px] leading-5 text-link">
          Adjust {tweaks} value{tweaks === 1 ? "" : "s"} of version {current?.n} in full screen
        </Link>
      )}
    </form>
  );
}

const fullScreenHref = (s: DesignSessionDetailDTO, nav: Nav, comment = false) =>
  `/design/${s.id}/mockups?round=${nav.round}&v=${nav.current?.n ?? 1}${comment ? "&comment=1" : ""}`;

/** "Round 2 of 2", which opens the other rounds. */
function RoundPicker({ nav }: { nav: Nav }) {
  const { rounds, round, latest, setRound, setN } = nav;
  if (rounds.length < 2) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="px-3 text-ink max-sm:-ml-3 [@media(pointer:coarse)]:h-11">
          Round {round} of {latest} <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 w-48">
        <DropdownMenuRadioGroup
          value={String(round)}
          onValueChange={(r) => {
            setRound(Number(r));
            setN(1);
          }}
        >
          {[...rounds].reverse().map((r) => (
            <DropdownMenuRadioItem key={r} value={String(r)}>
              Round {r}
              {r === latest && <span className="text-ink-muted">latest</span>}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Everything about a session that isn't the next move: on its mockups, then on the session itself. */
function SessionMenu({
  session: s,
  nav,
  saving,
  onChange,
  onMove,
  moreRef,
  onReplay,
  aboutMotion,
  onAboutMotion,
}: {
  session: DesignSessionDetailDTO;
  nav: Nav;
  saving: boolean;
  onChange: (status: DesignStatus) => void;
  /** Opens Move to… (its project and repos). */
  onMove: () => void;
  /** Takes focus back after a dialog opened from this menu. */
  moreRef: React.RefObject<HTMLButtonElement | null>;
  onReplay: () => void;
  aboutMotion: boolean;
  onAboutMotion: () => void;
}) {
  const [reopening, setReopening] = useState(false);
  const canReopen = s.status === "approved" || s.status === "building" || s.status === "done";
  const { current, preview, round, opening, openPreview } = nav;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {/* stays enabled while a move saves, so focus stays on it after a menu choice */}
          <Button
            ref={moreRef}
            size="icon"
            variant="ghost"
            aria-label="More actions"
            className="[@media(pointer:coarse)]:size-11"
          >
            {opening ? <Working /> : <Ellipsis />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={6} className="w-60">
          {current && (
            <>
              <DropdownMenuItem disabled={opening} onSelect={() => void openPreview()}>
                <AppWindow />
                {preview.data?.open && preview.data.round === round ? "Preview open" : "Open interactive preview"}
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={`/api/design/mockups/${current.id}`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink /> Open version {current.n} alone
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onReplay}>
                <RotateCcw /> Replay version {current.n}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onAboutMotion}>
                <Info /> {aboutMotion ? "Hide the motion note" : "About motion"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem onSelect={() => void copyText(s.id, "Session ID copied")}>
            <Copy /> Copy session ID
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onMove}>
            <FolderInput /> Move to…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {s.status === "done" && (
            <DropdownMenuItem disabled={saving} onSelect={() => onChange("building")}>
              <Undo2 /> Back to building
            </DropdownMenuItem>
          )}
          {canReopen && (
            <DropdownMenuItem disabled={saving} onSelect={() => setReopening(true)}>
              <RefreshCw /> Reopen…
            </DropdownMenuItem>
          )}
          {s.status === "abandoned" ? (
            // back to approved only when an approval still counts; otherwise it needs approving again
            <DropdownMenuItem
              disabled={saving}
              onSelect={() => onChange(s.currentApprovalId ? "approved" : "exploring")}
            >
              <Undo2 /> Restore
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled={saving} onSelect={() => onChange("abandoned")}>
              <Ban /> Abandon
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={reopening} onOpenChange={setReopening}>
        <AlertDialogContent
          // opened from the menu, it has no trigger of its own: focus goes back to More actions
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            moreRef.current?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Reopen this session?</AlertDialogTitle>
            <AlertDialogDescription>
              It goes back to Exploring, and the work needs approving again before more building.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => onChange("exploring")}>
              Reopen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** The one next move: approve the version picked, or move the build on. On a phone it stays over the dock. */
function NextMove({
  session: s,
  nav,
  saving,
  onChange,
}: {
  session: DesignSessionDetailDTO;
  nav: Nav;
  saving: boolean;
  onChange: (status: DesignStatus) => void;
}) {
  const next = NEXT_STEP[s.status];
  const change = s.rounds?.find((r) => r.round === nav.round)?.designSystemChange;
  const place =
    "max-sm:fixed max-sm:inset-x-3 max-sm:bottom-[calc(90px+env(safe-area-inset-bottom))] max-sm:z-30 max-sm:h-11 [@media(pointer:coarse)]:h-11";
  if (nav.canApprove && nav.current)
    return (
      <Button
        data-approve-trigger
        aria-describedby={[`version-tab-${nav.current.n}`, change ? "design-system-change-page" : ""]
          .filter(Boolean)
          .join(" ")}
        onClick={() => nav.setApproving(true)}
        className={place}
      >
        <Check /> Approve version {nav.current.n}
      </Button>
    );
  const status = (
    <span className="flex items-center gap-2 px-2 text-[14px] text-ink max-sm:hidden">
      <TurnMark turn={turnOf(s)} /> {statusSentence(s)}
    </span>
  );
  if (!next) return status;
  return (
    <>
      {status}
      <Button disabled={saving} onClick={() => onChange(next.to)} className={place}>
        {saving && <Working />}
        {next.label}
      </Button>
    </>
  );
}

/** The approval being built, where the session is filed, its skills and its ID. */
function DetailRows({ session: s, onMove }: { session: DesignSessionDetailDTO; onMove: () => void }) {
  const { approval: a, mockup: m } = currentApproval(s);
  const showApproval = !!a && ["approved", "building", "done"].includes(s.status);
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[14px]">
      {showApproval && (
        <>
          <dt className="text-ink-muted">Approved</dt>
          <dd className="[overflow-wrap:anywhere] text-ink">
            {m ? `Version ${m.n} “${m.title}”` : a.direction || a.summary}
            {a.source === "owner" && " in PIVOT"}
            {a.source === "chat" && " in the chat"} · {shortDate(a.createdAt)}
          </dd>
          <dt className="text-ink-muted">Note</dt>
          <dd className="[overflow-wrap:anywhere] text-ink-secondary">
            {a.details ? (
              // a chat approval's details already quote the user's words
              a.source === "chat" ? (
                a.details
              ) : (
                <q>{a.details}</q>
              )
            ) : (
              <span className="text-ink-muted">No note.</span>
            )}
          </dd>
        </>
      )}
      <dt className="text-ink-muted">Filed in</dt>
      <dd className="min-w-0">
        <SessionPlace session={s} onMove={onMove} />
      </dd>
      {s.targetProject && (
        <>
          <dt className="text-ink-muted">Saved as</dt>
          <dd className="[overflow-wrap:anywhere] text-ink-secondary">{s.targetProject}</dd>
        </>
      )}
      <SessionStackRows stack={s.stack} />
      <dt className="text-ink-muted">Started</dt>
      <dd className="text-ink-secondary">{shortDate(s.createdAt)}</dd>
      {/* what the user gives an agent to read this session again (get_design_session) */}
      <dt className="self-center text-ink-muted">Session ID</dt>
      <dd className="flex min-w-0 items-center gap-1">
        <code className="truncate font-mono text-[12px] text-ink-secondary">{s.id}</code>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Copy session ID"
          title="Copy session ID"
          className="shrink-0 text-ink-muted hover:text-ink [@media(pointer:coarse)]:size-11"
          onClick={() => void copyText(s.id, "Session ID copied")}
        >
          <Copy />
        </Button>
      </dd>
    </dl>
  );
}

/** The notes you sent on the last round that has some, as you wrote them. Older ones are in History. */
function YourNotes({ feedback }: { feedback: DesignFeedbackDTO[] }) {
  const notes = feedback.flatMap((f) => [
    ...(f.text ? [f.text] : []),
    ...f.pins.map((p) => p.text || "(no text)"),
    ...(f.tweaks ?? []).map((t) => tweakLine(t)),
  ]);
  return (
    <ol className="list-decimal space-y-1.5 pl-5 text-[14px] [overflow-wrap:anywhere] text-ink-secondary marker:text-ink-muted">
      {notes.map((t, i) => (
        <li key={i} className="whitespace-pre-wrap">
          {t}
        </li>
      ))}
    </ol>
  );
}

const MILESTONE_LABEL = { initial: "Brief", approved: "Approved brief", major_change: "Major change" } as const;
const DECISION_LABEL = {
  approval: "Approved",
  change: "Changed",
  deviation: "Deviation",
  qa: "QA report",
} as const;

/** A brief's own title: its first heading, without the markdown. */
function briefTitle(md: string) {
  const h = md.match(/^#{1,3}\s+(.+)$/m)?.[1] ?? md.split("\n").find((l) => l.trim()) ?? "";
  return h.replace(/[*_`]/g, "").trim();
}

const snapshotLine = (x: DesignSnapshotDTO) =>
  [
    briefTitle(x.markdown),
    x.note,
    x.referenceIds.length ? `${x.referenceIds.length} reference${x.referenceIds.length === 1 ? "" : "s"}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

const decisionLabel = (d: DesignDecisionDTO) =>
  DECISION_LABEL[d.kind] + (d.source === "owner" ? " in PIVOT" : d.source === "chat" ? " in the chat" : "");

function SnapshotBody({ x }: { x: DesignSnapshotDTO }) {
  return (
    <>
      <div className="text-sm">
        <Markdown>{x.markdown}</Markdown>
      </div>
      {x.referenceIds.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
          {x.referenceIds.map((r, i) => (
            <Link
              key={r}
              href={`/r/${r}`}
              className="rounded-full bg-surface-raised px-2.5 py-0.5 text-ink-secondary hover:text-ink hover:underline"
            >
              Reference {i + 1}
            </Link>
          ))}
        </p>
      )}
    </>
  );
}

const chevron = (
  <ChevronDown
    aria-hidden
    className="size-4 shrink-0 text-ink-muted transition-[rotate] duration-(--t-base) group-open:rotate-180 motion-reduce:transition-none"
  />
);

/**
 * One design session (design session 1b793901, "Two modes", approved 2026-12-29): its name, round and the one next move
 * on a line; the round's versions side by side; then what there is to read, in columns that fold: where it stands (with
 * the notes for the next round), your last notes, the references, the brief, the details and the history. At the
 * references step (no mockups yet) the proposed references stay open in full. Every brief and decision keeps its own
 * link (#brief-…, #decision-…, #references), which opens the part it sits in.
 */
export function DesignSessionView({ id }: { id: string }) {
  const qc = useQueryClient();
  const {
    data: s,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["design-session", id],
    queryFn: () => api<DesignSessionDetailDTO>(`/api/design/sessions/${id}`),
    // while the agent is working, new rounds and status moves show up without a reload
    refetchInterval: (q) =>
      q.state.data && ["exploring", "approved", "building"].includes(q.state.data.status) ? 5000 : false,
  });
  const [saving, setSaving] = useState(false);
  // Optimistic: the status changes on click, a failure puts it back and says why.
  const setStatus = async (status: DesignStatus, { undo = false } = {}) => {
    const key = ["design-session", id];
    const before = qc.getQueryData<DesignSessionDetailDTO>(key);
    if (!before || before.status === status) return;
    qc.setQueryData<DesignSessionDetailDTO>(key, { ...before, status });
    setSaving(true);
    try {
      await api(`/api/design/sessions/${id}`, { method: "PATCH", json: { status } });
      await qc.invalidateQueries({ queryKey: key });
      await qc.invalidateQueries({ queryKey: ["design-sessions"] });
      void qc.invalidateQueries({ queryKey: keys.counts });
      if (!undo)
        toast(`Status: ${DESIGN_STATUS_LABEL[status]}`, {
          action: { label: "Undo", onClick: () => setStatus(before.status, { undo: true }) },
        });
    } catch (err) {
      qc.setQueryData<DesignSessionDetailDTO>(key, (cur) => (cur ? { ...cur, status: before.status } : cur));
      toast.error(err instanceof Error ? err.message : "Could not change the status");
    } finally {
      setSaving(false);
    }
  };

  if (isLoading)
    return (
      <div role="status" className="px-4 pt-4 md:px-5 lg:px-7">
        <span className="sr-only">Loading the session</span>
        <div aria-hidden className="h-8 w-64 rounded-md bg-surface" />
        <div aria-hidden className="mt-14 flex gap-5 max-sm:flex-col">
          <div className="edge-light aspect-[8/5] grow-[2.2] basis-0 rounded-2xl plate" />
          <div className="edge-light aspect-[8/5] grow basis-0 self-start rounded-2xl plate" />
          <div className="edge-light aspect-[8/5] grow basis-0 self-start rounded-2xl plate" />
        </div>
      </div>
    );
  if (error || !s)
    return (
      <div className="edge-light mx-4 mt-6 grid min-h-[260px] place-content-center justify-items-center gap-3 rounded-2xl plate p-8 text-center md:mx-5 lg:mx-7">
        <p className="text-[15px] font-medium text-ink">This design session doesn’t exist</p>
        <Button variant="secondary" asChild>
          <Link href="/design">All design sessions</Link>
        </Button>
      </div>
    );
  return <Session session={s} saving={saving} onChange={setStatus} />;
}

function Session({
  session: s,
  saving,
  onChange,
}: {
  session: DesignSessionDetailDTO;
  saving: boolean;
  onChange: (status: DesignStatus) => void;
}) {
  const asked = Number(useSearchParams().get("round"));
  const nav = useMockupNav(s, { round: asked || undefined });
  const [width, setWidth] = useState<Width>("desktop");
  const [run, setRun] = useState(0);
  const [aboutMotion, setAboutMotion] = useState(false);
  const [moving, setMoving] = useState(false);
  const [allReferences, setAllReferences] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);

  // #brief-… and #decision-… open that item of the history, now and on later hash changes
  useEffect(() => {
    const openHash = () => {
      const el = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      // the item itself, and the collapsed row it sits in (History, References)
      let row = el?.closest("details");
      if (!el || !row) return;
      for (; row; row = row.parentElement?.closest("details")) row.open = true;
      el.scrollIntoView({ block: "start" });
    };
    openHash();
    window.addEventListener("hashchange", openHash);
    return () => window.removeEventListener("hashchange", openHash);
  }, []);

  const historyRef = useRef<HTMLOListElement>(null);
  const [expanded, setExpanded] = useState(false);
  const expandAll = () => {
    const next = !expanded;
    historyRef.current?.querySelectorAll("details").forEach((d) => (d.open = next));
    setExpanded(next);
  };
  // the label follows the rows, however they were opened (by hand, a #link, Expand all)
  const syncExpanded = () => {
    const rows = [...(historyRef.current?.querySelectorAll("details") ?? [])];
    setExpanded(rows.length > 0 && rows.every((d) => d.open));
  };

  const brief = s.snapshots.at(-1);
  const history = [
    ...s.snapshots.filter((x) => x.id !== brief?.id).map((x) => ({ at: x.createdAt, kind: "snapshot" as const, x })),
    ...s.decisions.map((d) => ({ at: d.createdAt, kind: "decision" as const, d })),
    ...(s.feedback ?? []).map((f) => ({ at: f.createdAt, kind: "feedback" as const, f })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const versionOf = (id: string | null) => {
    const m = id ? s.mockups.find((x) => x.id === id) : undefined;
    return m ? `version ${m.n} (round ${m.round})` : null;
  };
  const feedbackLine = (f: DesignFeedbackDTO) =>
    [
      f.text ? `“${f.text}”` : "",
      f.pins.length ? `${f.pins.length} note${f.pins.length === 1 ? "" : "s"}` : "",
      f.tweaks?.length ? `${f.tweaks.length} tweak${f.tweaks.length === 1 ? "" : "s"}` : "",
      versionOf(f.mockupId) ? `on ${versionOf(f.mockupId)}` : `whole round ${f.round}`,
      f.status === "open" ? "open" : `answered in round ${f.addressedRound}`,
    ]
      .filter(Boolean)
      .join(" · ");
  const label = (item: (typeof history)[number]) =>
    item.kind === "decision"
      ? decisionLabel(item.d)
      : item.kind === "feedback"
        ? "Feedback"
        : MILESTONE_LABEL[item.x.milestone];

  const candidates = s.candidates ?? [];
  const picked = candidates.filter((c) => c.selected);
  // at the references step (no mockups yet) the references are the page: they stay open and in full
  const referencesFirst = s.mockups.length === 0 && candidates.length > 0;

  const feedback = s.feedback ?? [];
  const noted = Math.max(0, ...feedback.map((f) => f.round));
  const lastNotes = feedback.filter((f) => f.round === noted);
  const openNotes = lastNotes.filter((f) => f.status === "open").length;
  // a part that opens to something long takes the row to itself
  const wide = "lg:open:col-span-full";

  return (
    <div className="px-4 pt-3 pb-36 md:px-5 lg:px-7 lg:pb-20">
      <header className="flex flex-wrap items-center gap-x-2 gap-y-3">
        <div className={cn("flex min-w-0 grow items-start gap-1.5", nav.current ? "basis-[320px]" : "basis-0")}>
          <Button size="icon" variant="ghost" asChild className="[@media(pointer:coarse)]:size-11">
            <Link href="/design" aria-label="Design sessions">
              <ArrowLeft />
            </Link>
          </Button>
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 [@media(pointer:coarse)]:pt-1">
            <h1 className="min-w-0 py-1 text-[20px] leading-7 font-medium tracking-[-0.015em] [overflow-wrap:anywhere]">
              {s.title}
            </h1>
            <RoundPicker nav={nav} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {nav.current ? (
            <>
              {nav.canApprove && (
                <Button variant="secondary" asChild className="max-sm:order-2 max-sm:size-11 max-sm:p-0">
                  <Link href={fullScreenHref(s, nav, true)} aria-label={`Comment on version ${nav.current.n}`}>
                    <MessageCircle /> <span className="max-sm:hidden">Comment</span>
                  </Link>
                </Button>
              )}
              <WidthSwitch value={width} onChange={setWidth} className="max-sm:order-1" />
              <Button size="icon" variant="ghost" asChild className="max-sm:order-3 max-sm:size-11">
                <Link href={fullScreenHref(s, nav)} aria-label="Full screen" title="Full screen">
                  <Maximize />
                </Link>
              </Button>
            </>
          ) : null}
          <div className="max-sm:order-4">
            <SessionMenu
              session={s}
              nav={nav}
              saving={saving}
              onChange={onChange}
              onMove={() => setMoving(true)}
              moreRef={moreRef}
              onReplay={() => setRun((r) => r + 1)}
              aboutMotion={aboutMotion}
              onAboutMotion={() => setAboutMotion((o) => !o)}
            />
          </div>
          <NextMove session={s} nav={nav} saving={saving} onChange={onChange} />
        </div>
      </header>
      <MoveSessionDialog
        session={s}
        open={moving}
        onOpenChange={setMoving}
        returnFocus={() => moreRef.current?.focus()}
      />

      <div className="mt-4 space-y-4">
        {aboutMotion && nav.current && <MotionNote nav={nav} />}
        <RoundNotices session={s} nav={nav} />
        {nav.current ? (
          <VersionBoards nav={nav} width={width} run={run} />
        ) : referencesFirst ? (
          <DesignCandidates candidates={candidates} />
        ) : (
          <div className="edge-light grid min-h-[260px] place-content-center rounded-2xl plate p-8 text-center text-[14px] text-ink-muted">
            No mockups yet
          </div>
        )}
      </div>
      {nav.current && (
        <ApproveDialog
          mockup={nav.current}
          sessionId={s.id}
          open={nav.approving}
          onOpenChange={nav.setApproving}
          initialNote={nav.pick && nav.pick.mockupId === nav.current.id ? nav.pick.note : ""}
          round={s.rounds?.find((r) => r.round === nav.round)}
          project={s.targetProject}
        />
      )}

      <div className="mt-9 grid items-start gap-x-9 border-t border-divider pt-4 sm:grid-cols-2 lg:grid-cols-4">
        <Fold title="Where it stands" defaultOpen>
          <p className="flex items-center gap-2 text-[14px] text-ink" aria-live="polite">
            {saving ? <Working className="size-3.5" label="Saving" /> : <TurnMark turn={turnOf(s)} />}
            {statusSentence(s)}
          </p>
          <p className="text-[14px] text-ink-secondary">{nextWords(s)}</p>
          {nav.canApprove && nav.current && <NotesForm session={s} nav={nav} />}
        </Fold>
        {lastNotes.length > 0 && (
          <Fold
            title={`Your notes, round ${noted}`}
            summary={openNotes ? "sent" : `answered in round ${lastNotes[0].addressedRound}`}
            defaultOpen
          >
            <YourNotes feedback={lastNotes} />
          </Fold>
        )}
        {candidates.length > 0 && !referencesFirst && (
          <Fold
            title="References"
            summary={picked.length || candidates.length}
            defaultOpen
            className={cn(allReferences && wide)}
          >
            <DesignCandidates candidates={candidates} bare all={allReferences} onAll={setAllReferences} />
          </Fold>
        )}
        {brief && (
          <Fold id={`brief-${brief.id}`} title="Brief" className={cn("scroll-mt-28", wide)}>
            <div className="max-w-[80ch]">
              <p className="mb-2 text-[13px] text-ink-muted">
                {[
                  brief.note,
                  brief.referenceIds.length
                    ? `${brief.referenceIds.length} reference${brief.referenceIds.length === 1 ? "" : "s"}`
                    : "",
                  MILESTONE_LABEL[brief.milestone],
                  shortDate(brief.createdAt),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <SnapshotBody x={brief} />
            </div>
          </Fold>
        )}
        <Fold title="Details">
          <DetailRows session={s} onMove={() => setMoving(true)} />
        </Fold>
        {history.length > 0 && (
          <Fold title="History" summary={history.length} className={wide}>
            <div className="max-w-5xl space-y-2">
              {history.length > 1 && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[13px] text-ink-muted">Newest first</span>
                  <Button size="sm" variant="ghost" onClick={expandAll}>
                    {expanded ? "Collapse all" : "Expand all"}
                  </Button>
                </div>
              )}
              <ol ref={historyRef} className="space-y-0.5">
                {history.map((item) => {
                  const key =
                    item.kind === "decision"
                      ? `decision-${item.d.id}`
                      : item.kind === "feedback"
                        ? `feedback-${item.f.id}`
                        : `brief-${item.x.id}`;
                  return (
                    <li key={key}>
                      <details id={key} onToggle={syncExpanded} className="group scroll-mt-28 rounded-lg bg-surface">
                        <summary className="flex cursor-pointer list-none items-start gap-3 rounded-lg px-3.5 py-2.5 text-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid sm:grid sm:grid-cols-[150px_120px_1fr_16px] [&::-webkit-details-marker]:hidden">
                          <span className="font-medium text-ink-secondary max-sm:hidden">{label(item)}</span>
                          <span className="text-[13px] text-ink-muted max-sm:hidden">{dateTime(item.at)}</span>
                          <span className="min-w-0 flex-1 text-ink group-open:whitespace-normal sm:truncate">
                            <span className="text-ink-secondary sm:hidden">{label(item)} · </span>
                            {item.kind === "decision"
                              ? item.d.summary
                              : item.kind === "feedback"
                                ? feedbackLine(item.f)
                                : snapshotLine(item.x)}
                          </span>
                          <span className="mt-0.5">{chevron}</span>
                        </summary>
                        <div className="space-y-2 px-3.5 pb-3.5 text-sm text-ink-secondary">
                          <p className="text-[13px] text-ink-muted sm:hidden">{dateTime(item.at)}</p>
                          {item.kind === "feedback" ? (
                            <>
                              {item.f.text && <p className="whitespace-pre-wrap text-ink">{item.f.text}</p>}
                              {item.f.pins.length > 0 && (
                                <ol className="space-y-1">
                                  {item.f.pins.map((p, i) => (
                                    <li key={i}>
                                      <span className="font-mono text-ink-muted">{p.n ?? i + 1}</span> ·{" "}
                                      {p.element ? (
                                        <span className="font-mono text-ink">{elementName(p.element)}</span>
                                      ) : (
                                        <span className="text-ink-muted">
                                          Spot at {p.x}, {p.y}
                                        </span>
                                      )}{" "}
                                      — {p.text || "(no text)"}{" "}
                                      <span className="text-[12px] text-ink-muted">({item.f.width}px render)</span>
                                    </li>
                                  ))}
                                </ol>
                              )}
                              {(item.f.tweaks?.length ?? 0) > 0 && (
                                <ul className="space-y-1">
                                  {item.f.tweaks.map((t) => (
                                    <li key={t.name}>
                                      <span className="font-mono text-ink">{tweakLine(t)}</span>{" "}
                                      <span className="text-[12px] text-ink-muted">({t.label})</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              <p className="text-[13px] text-ink-muted">
                                {item.f.status === "open"
                                  ? "Open: Claude answers it with a new round."
                                  : `Answered in round ${item.f.addressedRound}.`}
                              </p>
                            </>
                          ) : item.kind === "decision" ? (
                            <>
                              {item.d.direction && <p>Direction: {item.d.direction}</p>}
                              {item.d.details && <Markdown>{item.d.details}</Markdown>}
                              {!item.d.direction && !item.d.details && <p className="text-ink-muted">Nothing more.</p>}
                            </>
                          ) : (
                            <SnapshotBody x={item.x} />
                          )}
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ol>
            </div>
          </Fold>
        )}
      </div>
    </div>
  );
}
