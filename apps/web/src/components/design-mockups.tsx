"use client";

import { Check, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { PreviewState } from "@pivot/core/preview-launcher";
import type { DesignMockupDTO, DesignRoundDTO, DesignSessionDetailDTO } from "@pivot/core/types";
import { Working } from "@/components/brand";
import { DesignSystemBox, DesignSystemDialog } from "@/components/mockup-feedback";
import { MockupFrame } from "@/components/mockup-frame";
import { WIDTHS, type Width } from "@/components/preview-widths";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, keys } from "@/lib/api";
import { cn } from "@/lib/utils";

/** The direction an approval of this version records (the same words as the app's owner approvals). */
export const directionOf = (m: DesignMockupDTO) => `Version ${m.n}: ${m.title} (round ${m.round})`;

const REDUCE = "(prefers-reduced-motion: reduce)";
/** The browser's own reduced-motion setting, live (null before hydration). Never overridden: mockups follow it. */
export function useReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = matchMedia(REDUCE);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => matchMedia(REDUCE).matches,
    () => null,
  );
}

/** `n` when it is a bar's height (0 to `max` px), otherwise 0: DevTools docked in the window, or another screen's offset. */
const barHeight = (n: number | undefined, max: number) => (n && n > 0 && n <= max ? n : 0);

/**
 * The viewport a site gets in this browser in full screen on the owner's screen: the screen's size without the menu
 * bar's strip (the notch, on a MacBook) and the browser's own tabs and toolbar. The Dock hides in full screen, so it
 * doesn't count, and neither does how big PIVOT's window is now. A screen narrower than a laptop's (a phone) has no
 * desktop viewport of its own, so it gets a 1440 × 900 one.
 */
function screenViewport() {
  const { width, height, availTop } = window.screen as Screen & { availTop?: number };
  if (width < 1024) return { w: WIDTHS.desktop, h: 900 };
  return { w: width, h: height - barHeight(availTop, 50) - barHeight(window.outerHeight - window.innerHeight, 200) };
}

/**
 * Approve one version, exactly as shown. A note is only for something the build should do differently, so its field
 * stays closed until asked for. The dialog keeps a stray click from approving.
 */
export function ApproveDialog({
  mockup,
  sessionId,
  open,
  onOpenChange,
  initialNote = "",
  round,
  project,
}: {
  mockup: DesignMockupDTO;
  sessionId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The note written when the version was chosen in the preview. */
  initialNote?: string;
  /** The version's round: when it proposes a DESIGN.md change, approving also writes that change into the project. */
  round?: DesignRoundDTO;
  /** The target project, to name where the change is written. */
  project?: string;
}) {
  const [viewChange, setViewChange] = useState(false);
  const qc = useQueryClient();
  const [note, setNote] = useState(initialNote);
  const [lastInitial, setLastInitial] = useState(initialNote);
  if (initialNote !== lastInitial) {
    setLastInitial(initialNote);
    setNote(initialNote);
  }
  const [noting, setNoting] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [saving, setSaving] = useState(false);
  // A single-use challenge for this version and digest, fetched fresh for every attempt: `null` while loading, `false`
  // when no owner passphrase is set yet.
  const [attempt, setAttempt] = useState(0);
  const prepared = useQuery({
    queryKey: ["approval-challenge", mockup.id, mockup.digest, attempt],
    queryFn: () =>
      api<{ ready: boolean; challenge?: string; setup?: string }>(
        `/api/design/mockups/${mockup.id}/approval-challenge?session=${sessionId}&digest=${mockup.digest}`,
      ),
    enabled: open,
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
  });
  const challenge = prepared.data ? (prepared.data.ready && prepared.data.challenge) || false : null;
  const approve = async () => {
    if (!challenge) return;
    setSaving(true);
    try {
      const s = await api<DesignSessionDetailDTO>(`/api/design/mockups/${mockup.id}/approve`, {
        method: "POST",
        // the digest of the copy this page shows, the session and a single-use challenge: the approval is bound to
        // exactly that content, and only the owner passphrase makes it the owner's
        json: { note, digest: mockup.digest, sessionId, challenge, passphrase },
      });
      qc.setQueryData(["design-session", sessionId], s);
      await qc.invalidateQueries({ queryKey: ["design-sessions"] });
      void qc.invalidateQueries({ queryKey: keys.counts });
      await api(`/api/design/sessions/${sessionId}/preview`, { method: "DELETE" }).catch(() => {});
      onOpenChange(false);
      setNote("");
      setNoting(false);
      setPassphrase("");
      toast.success(`Approved version ${mockup.n}`, {
        description: "A Claude Code session waiting on this starts building it.",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not approve this version");
      setAttempt((a) => a + 1); // each challenge works once
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (saving) return;
        if (!o) {
          setAttempt((a) => a + 1);
          setNoting(false);
        }
        onOpenChange(o);
      }}
    >
      <DialogContent
        className="sm:max-w-lg"
        // the dialog has no Radix trigger: focus goes back to the button, or to the chosen version once it is approved
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          (
            document.querySelector<HTMLElement>("[data-approve-trigger]") ??
            document.querySelector<HTMLElement>("[role=tab][aria-selected=true], [data-version][aria-pressed=true]")
          )?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>
            Approve version {mockup.n}, “{mockup.title}”?
          </DialogTitle>
          <DialogDescription>
            Claude builds this version exactly as shown, its motion included (digest{" "}
            <span className="font-mono">{mockup.digest.slice(0, 12)}</span>).
          </DialogDescription>
        </DialogHeader>
        {round?.designSystemChange && (
          <p className="rounded-lg bg-surface-raised px-3 py-2.5 text-[13px] text-ink-secondary">
            Approving also writes this round&rsquo;s DESIGN.md change into {project || "the project"}:{" "}
            <span className="text-ink">{round.designSystemChange.summary}</span>.{" "}
            <button
              type="button"
              onClick={() => setViewChange(true)}
              className="rounded-sm text-link outline-none focus-visible:outline-2 focus-visible:outline-accent-text focus-visible:outline-solid"
            >
              View change
            </button>
            <DesignSystemDialog round={round} open={viewChange} onOpenChange={setViewChange} />
          </p>
        )}
        {noting || note ? (
          <div className="space-y-1.5">
            <Label htmlFor="approve-note">What should be different</Label>
            <Textarea
              id="approve-note"
              autoFocus={noting}
              value={note}
              onChange={(e) => {
                setNoting(true); // clearing the text doesn't close the field under the cursor
                setNote(e.target.value);
              }}
              maxLength={5000}
              rows={4}
              placeholder="Keep the table from version 2."
            />
          </div>
        ) : (
          <Button variant="ghost" size="sm" className="-ml-3 justify-self-start" onClick={() => setNoting(true)}>
            Ask for a change
          </Button>
        )}
        {prepared.error ? (
          <p role="alert" className="text-[13px] text-danger">
            {prepared.error.message}
          </p>
        ) : challenge === false ? (
          <p role="alert" className="text-[13px] text-ink-muted">
            Approving needs your owner passphrase, so that only you can approve, never an agent. Set it once in your own
            terminal: <span className="font-mono [overflow-wrap:anywhere] text-ink">{prepared.data?.setup}</span>, then
            open this dialog again.
          </p>
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor="approve-passphrase">Owner passphrase</Label>
            <Input
              id="approve-passphrase"
              type="password"
              autoComplete="current-password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && passphrase && !saving && void approve()}
            />
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" disabled={saving} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={saving || !challenge || !passphrase} onClick={approve}>
            {saving ? <Working /> : <Check />} Approve
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Which round and version are shown, the approval state, the interactive preview window and its pending pick, and the
 * version keys (1–9, ←/→): shared by the session page and the full-screen view.
 */
export function useMockupNav(s: DesignSessionDetailDTO, asked: { round?: number; n?: number } = {}) {
  const rounds = [...new Set(s.mockups.map((m) => m.round))].sort((a, b) => a - b);
  const latest = rounds.at(-1) ?? 0;
  const askedRound = asked.round !== undefined && rounds.includes(asked.round) ? asked.round : undefined;
  const approvals = s.decisions.filter((d) => d.kind === "approval");
  // the approval that counts now: none after a reopen or a major change, even if older ones exist
  const lastApproval = approvals.find((d) => d.id === s.currentApprovalId);
  // an approval names its version by id and digest; older ones only by their direction's words
  const isApproved = (m: DesignMockupDTO) =>
    lastApproval?.binding ? lastApproval.binding.mockupId === m.id : lastApproval?.direction === directionOf(m);
  // after an approval the page opens on the approved version; `?round=` still picks a round
  const approvedMockup = s.status !== "exploring" ? s.mockups.find(isApproved) : undefined;
  const [round, setRound] = useState(askedRound ?? approvedMockup?.round ?? latest);
  const [n, setN] = useState(askedRound !== undefined ? (asked.n ?? 1) : approvedMockup ? approvedMockup.n : 1);
  const [approving, setApproving] = useState(false);
  const qc = useQueryClient();
  const canApprove = s.status === "exploring";

  // The interactive preview window PIVOT opens for this session, and the version chosen there, if any.
  const preview = useQuery({
    queryKey: ["design-preview", s.id],
    queryFn: () => api<PreviewState>(`/api/design/sessions/${s.id}/preview`),
    refetchInterval: (q) => (q.state.data?.open || canApprove ? 2000 : false),
  });
  const pick = canApprove ? (preview.data?.pick ?? null) : null;
  const [opening, setOpening] = useState(false);
  const openPreview = async () => {
    setOpening(true);
    try {
      const st = await api<PreviewState>(`/api/design/sessions/${s.id}/preview`, { method: "POST", json: { round } });
      qc.setQueryData(["design-preview", s.id], st);
      if (st.error) toast.error(st.error);
      else toast.success("The interactive preview opened in its own window.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open the preview");
    } finally {
      setOpening(false);
    }
  };
  const dismissPick = async () => {
    const st = await api<PreviewState>(`/api/design/sessions/${s.id}/preview`, { method: "DELETE" });
    qc.setQueryData(["design-preview", s.id], st);
  };
  // A version chosen in the preview: show it here and open its approval once.
  const [handledPick, setHandledPick] = useState<string | null>(null);
  if (pick && pick.at !== handledPick) {
    setHandledPick(pick.at);
    setRound(pick.round);
    setN(pick.n);
    setApproving(true);
  }

  // a new round arriving (the page refreshes while exploring) opens on its first version
  const seen = useRef(latest);
  useEffect(() => {
    if (latest > seen.current) {
      seen.current = latest;
      setRound(latest);
      setN(1);
    }
  }, [latest]);

  const versions = s.mockups.filter((m) => m.round === round);
  const current = versions.find((m) => m.n === n) ?? versions[0];
  const interactiveCount = versions.filter((m) => m.interactive).length;
  // the "Interactive" chip only tells versions apart in a round that mixes static and interactive ones
  const mixed = interactiveCount > 0 && interactiveCount < versions.length;
  const brokenBinding = lastApproval?.binding && lastApproval.binding.status !== "bound" ? lastApproval.binding : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || approving) return;
      const t = e.target as HTMLElement | null;
      // other controls keep their own keys: fields, dialogs, menus, the round and width radios, history rows, links
      if (
        t?.closest(
          "input, textarea, select, [contenteditable], [role=dialog], [role=menu], [role=radiogroup], summary, a, button:not([role=tab], [data-version])",
        )
      )
        return;
      const count = versions.length;
      let next: number | null = null;
      if (/^[1-9]$/.test(e.key) && Number(e.key) <= count) next = Number(e.key);
      else if (e.key === "ArrowRight" && count > 1) next = (n % count) + 1;
      else if (e.key === "ArrowLeft" && count > 1) next = ((n + count - 2) % count) + 1;
      if (next === null) return;
      e.preventDefault();
      setN(next);
      // focus follows the selection when it was on a version's name (a tab in the full-screen drawer)
      if (t?.matches("[role=tab], [data-version]"))
        requestAnimationFrame(() => document.getElementById(`version-tab-${next}`)?.focus());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [versions.length, approving, n]);

  /** The next or previous version in the round, wrapping around. */
  const step = (by: 1 | -1) => {
    const count = versions.length;
    if (count > 1) setN(((n - 1 + by + count) % count) + 1);
  };

  return {
    rounds,
    latest,
    round,
    setRound,
    n,
    setN,
    step,
    versions,
    current,
    isApproved,
    canApprove,
    approving,
    setApproving,
    preview,
    pick,
    opening,
    openPreview,
    dismissPick,
    interactiveCount,
    mixed,
    brokenBinding,
  };
}

/** The size of the page a version is drawn at: the owner's own screen for Desktop, the device for the others. */
function usePageSize(width: Width) {
  const [screen, setScreen] = useState({ w: WIDTHS.desktop as number, h: 900 });
  useEffect(() => {
    const read = () => setScreen(screenViewport());
    read();
    // the window moved to another screen, or its browser bars changed
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  if (width === "desktop") return screen;
  return width === "tablet" ? { w: WIDTHS.tablet, h: 1112 } : { w: WIDTHS.phone, h: 844 };
}

/**
 * The versions of a round side by side (design session 1b793901, "Two modes", approved 2026-12-29): each with its
 * number and title above it, the one picked larger and ringed. Pressing another picks it; the picked one scrolls.
 * From four versions on, the picked one takes two columns and two rows of a three-column grid. A phone stacks them.
 */
export function VersionBoards({
  nav,
  width,
  run,
}: {
  nav: ReturnType<typeof useMockupNav>;
  width: Width;
  /** A new number loads the picked version again (Replay). */
  run: number;
}) {
  const { versions, current, setN, isApproved, mixed } = nav;
  const page = usePageSize(width);
  // M5: the frames travel to a new width; not on arrival, when the owner's real screen size replaces the first guess
  const [shown, setShown] = useState(width);
  const [travels, setTravels] = useState(false);
  if (width !== shown) {
    setShown(width);
    setTravels(true);
  }
  if (!current) return null;
  const many = versions.length > 3;
  return (
    <div
      role="group"
      aria-label={`Versions of round ${current.round}`}
      data-width={width}
      className={cn(
        "flex flex-col gap-x-5 gap-y-8",
        many ? "sm:grid sm:grid-flow-dense sm:grid-cols-3" : "sm:flex-row sm:items-start",
      )}
    >
      {versions.map((m) => {
        const on = m.id === current.id;
        return (
          <section
            key={m.id}
            aria-labelledby={`version-tab-${m.n}`}
            style={many || width === "phone" ? undefined : { flexGrow: on ? 2.2 : 1 }}
            className={cn(
              "min-w-0 basis-0 transition-[flex-grow] duration-(--t-travel) ease-(--ease-move) motion-reduce:transition-none",
              width === "phone" && "sm:grow",
              many && on && "sm:col-span-2 sm:row-span-2",
            )}
          >
            <div className="mb-2 flex min-h-8 items-center gap-2">
              <button
                type="button"
                id={`version-tab-${m.n}`}
                data-version={m.n}
                aria-pressed={on}
                aria-keyshortcuts={m.n <= 9 ? String(m.n) : undefined}
                onClick={() => setN(m.n)}
                className="-ml-2 h-8 min-w-0 truncate rounded-md px-2 text-left text-[14px] text-ink-secondary transition-colors duration-(--t-fast) outline-none hover:bg-surface-raised hover:text-ink focus-visible:outline-2 focus-visible:outline-accent-text focus-visible:outline-solid aria-pressed:font-medium aria-pressed:text-ink [@media(pointer:coarse)]:h-11"
              >
                {m.n}. {m.title}
              </button>
              {mixed && m.interactive && (
                <span className="shrink-0 rounded-full bg-surface-raised px-2 text-[12px] leading-5 text-ink-secondary">
                  Interactive
                </span>
              )}
              {isApproved(m) && (
                <span className="flex shrink-0 items-center gap-1 text-[13px] text-ink-secondary">
                  <Check className="size-3.5 text-success" aria-hidden /> Approved
                </span>
              )}
            </div>
            <div
              id={on ? "mockup-panel" : undefined}
              style={{ maxWidth: width === "desktop" ? "100%" : page.w }}
              className={cn(
                "pic-edge relative rounded-2xl ease-(--ease-move) motion-reduce:transition-none",
                travels
                  ? "transition-[max-width,box-shadow,filter] duration-(--t-travel)"
                  : "transition-[box-shadow,filter] duration-(--t-base)",
                on ? "shadow-[0_0_0_3px_var(--canvas),0_0_0_5px_var(--ink)]" : "cursor-pointer hover:brightness-108",
              )}
              // the name above is the button; pressing the picture picks it too
              onClick={on ? undefined : () => setN(m.n)}
            >
              <div
                style={{ aspectRatio: `${page.w} / ${page.h}` }}
                className={cn(
                  "max-h-[80vh] w-full",
                  travels &&
                    "transition-[aspect-ratio] duration-(--t-travel) ease-(--ease-move) motion-reduce:transition-none",
                )}
              >
                <MockupFrame
                  id={m.id}
                  title={`Version ${m.n}: ${m.title}`}
                  width={page.w}
                  run={on ? run : 0}
                  still={!on}
                  className="size-full"
                />
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** What sits between the header and the versions: a DESIGN.md change to read, a broken approval, a choice to confirm. */
export function RoundNotices({
  session: s,
  nav,
}: {
  session: DesignSessionDetailDTO;
  nav: ReturnType<typeof useMockupNav>;
}) {
  const { round, setRound, setN, canApprove, brokenBinding, pick, setApproving, dismissPick } = nav;
  return (
    <div className="space-y-3 empty:hidden">
      {canApprove && (
        <DesignSystemBox round={s.rounds?.find((r) => r.round === round)} id="design-system-change-page" />
      )}
      {brokenBinding && (
        <p role="alert" className="text-[14px] text-danger">
          The approved version{" "}
          {brokenBinding.status === "missing" ? "is no longer stored" : "changed since it was approved"}: it can’t be
          built until a version is approved again.
        </p>
      )}
      {pick && (
        <div
          role="status"
          className="edge-light flex flex-wrap items-center gap-2 rounded-2xl plate py-2 pr-2 pl-4 text-sm"
        >
          <span className="text-ink">
            You chose version {pick.n}, “{pick.title}”, in the preview.
          </span>
          <span className="ml-auto flex gap-1.5">
            <Button
              variant="secondary"
              className="[@media(pointer:coarse)]:h-11"
              onClick={() => {
                setRound(pick.round);
                setN(pick.n);
                setApproving(true);
              }}
            >
              <Check /> Approve it…
            </Button>
            <Button
              size="icon"
              variant="ghost"
              onClick={dismissPick}
              aria-label="Dismiss the choice"
              className="[@media(pointer:coarse)]:size-11"
            >
              <X />
            </Button>
          </span>
        </div>
      )}
    </div>
  );
}

/** What a mockup's motion does here and where to see it run ("About motion" in the session's menu). */
export function MotionNote({ nav }: { nav: ReturnType<typeof useMockupNav> }) {
  const { versions, current, interactiveCount } = nav;
  const reduce = useReducedMotion();
  return (
    <p className="max-w-[68ch] rounded-lg bg-surface px-3.5 py-2.5 text-[13px] text-ink-muted">
      {interactiveCount === versions.length
        ? `${versions.length === 1 ? "This version is" : "All versions are"} interactive: ${versions.length === 1 ? "its" : "their"} motion runs in the interactive preview. `
        : current?.interactive
          ? "Interactive version: its motion runs in the interactive preview. "
          : ""}
      Motion follows your browser
      {reduce !== null && (
        <>
          , which has reduced motion <b className="font-medium text-ink">{reduce ? "on" : "off"}</b>
        </>
      )}
      . To preview the other setting, switch Reduce motion in your system settings, or use Motion: reduced in the
      interactive preview, then press Replay.
    </p>
  );
}
