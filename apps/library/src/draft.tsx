import { Check, CircleAlert, Download, Ellipsis, Fingerprint, Trash2 } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Working } from "@/components/brand";
import { Fold } from "@/components/fold";
import {
  fieldsReady,
  LibraryFieldsForm,
  LibrarySaved,
  LibrarySteps,
  type CardFields,
} from "@/components/library-draft";
import { LibraryStage } from "@/components/library-stage";
import { Pill } from "@/components/preview-widths";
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
import { Checkbox } from "@/components/ui/checkbox";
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
import { Textarea } from "@/components/ui/textarea";
import type { DraftDetail } from "../shared/api";
import { said } from "./api";
import { BackLink, TITLE } from "./item";
import { confirmed, Locked, owner, passkeySaid, useOwner } from "./owner-api";
import { go, tabHref } from "./router";
import { refresh } from "./store";
import { picture, plural } from "./words";

const TABS = ["Preview", "Prompt", "Report"] as const;
const PROMPT_MIN = 200;

export function DraftPage({ id }: { id: string }) {
  const got = useOwner<DraftDetail>(`/api/admin/drafts/${id}`);
  return <Locked of={got}>{(d) => <Draft key={d.id} draft={d} />}</Locked>;
}

type Text = { fields: CardFields; prompt: string };
/** Keeps what the owner types, half a second after they stop, and at once before it is published. */
function useSaved(id: string, now: Text, ok: boolean) {
  const json = JSON.stringify(now);
  const kept = useRef(json);
  const [first] = useState(json);
  const [done, setDone] = useState(json);
  const latest = useRef({ json, ok });
  useLayoutEffect(() => {
    latest.current = { json, ok };
  }, [json, ok]);
  const save = useCallback(async () => {
    const { json: next, ok: may } = latest.current;
    if (next === kept.current || !may) return;
    const was = kept.current;
    kept.current = next;
    try {
      await owner(`/api/admin/drafts/${id}`, { method: "PATCH", body: JSON.parse(next) });
      setDone(next);
    } catch (e) {
      kept.current = was;
      throw e;
    }
  }, [id]);
  useEffect(() => {
    const t = setTimeout(() => {
      save().catch((e) => toast.error("Your changes aren’t saved", { description: said(e) }));
    }, 500);
    return () => clearTimeout(t);
  }, [json, ok, save]);
  // leaving within that half second
  useEffect(() => () => void save().catch(() => {}), [save]);
  const state = json === done ? (json === first ? null : "Saved") : ok ? "Saving" : "Not saved yet";
  return { save, state };
}

function Draft({ draft: d }: { draft: DraftDetail }) {
  const [v, setV] = useState<CardFields>({
    name: d.name,
    description: d.description,
    type: d.type,
    colour: d.colour,
    styles: d.styles,
  });
  const [prompt, setPrompt] = useState(d.prompt);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Preview");
  const [accepted, setAccepted] = useState(false);
  const [ask, setAsk] = useState(false);
  const [drop, setDrop] = useState(false);
  const ready = fieldsReady(v) && prompt.trim().length >= PROMPT_MIN;
  const { save, state } = useSaved(d.id, { fields: v, prompt }, ready);
  const toDecide = d.errors > 0 && !accepted;
  const tabs = (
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
          {t === "Report" && toDecide && <span className="text-warning tabular-nums">{d.errors}</span>}
        </Pill>
      ))}
    </div>
  );
  return (
    <div className="flex-1 px-4 pt-3 pb-16 md:px-5 lg:px-7">
      <div className="grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(280px,1fr)_minmax(0,3fr)] lg:grid-rows-[auto_1fr]">
        <header className="min-w-0">
          <BackLink to={tabHref("drafts")}>Drafts</BackLink>
          <h1 className={TITLE}>{v.name.trim() || "No name"}</h1>
          <p className="mt-3 text-[14px] text-ink-secondary">
            {d.replaces ? `Version ${d.replaces + 1} of a published design.` : "New. Only you can see it."}
            {d.waitsFor && ` It waits for ${d.waitsFor}, the kit it is built with.`}
          </p>
          <LibrarySaved state={state} />
          <div className="mt-4 flex items-center gap-1.5">
            <Button disabled={!ready || !!d.waitsFor} className="max-lg:h-11" onClick={() => setAsk(true)}>
              Publish…
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="More actions" className="max-lg:size-11">
                  <Ellipsis />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-56">
                <DropdownMenuItem onSelect={() => location.assign(`/api/admin/drafts/${d.id}/files`)}>
                  <Download /> Download the files
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => setDrop(true)}>
                  <Trash2 /> Delete draft
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <div className="min-w-0 space-y-3 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <LibraryStage
            of={{ id: d.id, name: v.name, kind: d.kind, shot: (w) => picture({ media: d.id }, w), preview: d.preview }}
            tabs={tabs}
          >
            {tab === "Prompt" ? (
              <div role="tabpanel" aria-label="Prompt" className="space-y-2">
                <div className="flex min-h-8 items-center gap-3 text-[14px] text-ink-muted">
                  <p>What people paste in Claude Code. The link is made for each person when they copy.</p>
                  {prompt !== d.prompt && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="ml-auto max-lg:h-11"
                      onClick={() => setPrompt(d.prompt)}
                    >
                      Undo edits
                    </Button>
                  )}
                </div>
                <Textarea
                  aria-label="Prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  aria-invalid={prompt.trim().length < PROMPT_MIN}
                  className="field-sizing-fixed h-[max(420px,calc(100dvh-250px))] resize-none rounded-2xl px-5 py-4 font-mono text-[13px]"
                />
                {prompt.trim().length < PROMPT_MIN && (
                  <p className="text-[13px] text-danger">
                    Too short to build from. Say what to keep and what to change.
                  </p>
                )}
              </div>
            ) : tab === "Report" ? (
              <div role="tabpanel" aria-label="Report" className="space-y-4">
                {d.errors > 0 && (
                  <div className="edge-light flex gap-3 rounded-2xl plate px-4 py-3.5">
                    <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                    <div className="min-w-0 text-[14px]">
                      <h2 className="font-medium text-ink">
                        {accepted
                          ? `You accepted ${d.errors === 1 ? "this error" : "these errors"}`
                          : `${plural(d.errors, "error")} for you to decide`}
                      </h2>
                      <ul className="mt-0.5 grid gap-1 break-words text-ink-secondary">
                        {d.report.check?.open.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="mt-3 max-lg:h-11"
                        onClick={() => setAccepted(!accepted)}
                      >
                        {accepted ? (
                          "Undo"
                        ) : (
                          <>
                            <Check /> Accept {d.errors === 1 ? "this error" : "these errors"}
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                )}
                <LibrarySteps done={d.report.steps} toDecide={toDecide} />
              </div>
            ) : undefined}
          </LibraryStage>
        </div>
        <div className="min-w-0 lg:mt-1">
          <Fold title="Name and filters" defaultOpen line>
            <LibraryFieldsForm value={v} onChange={setV} />
          </Fold>
          <Changes of={d.changed} />
        </div>
      </div>
      <PublishDialog open={ask} onOpenChange={setAsk} draft={d} name={v.name} accepted={accepted} before={save} />
      <AlertDialog open={drop} onOpenChange={setDrop}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this draft?</AlertDialogTitle>
            <AlertDialogDescription>
              The design stays in your PIVOT. You can prepare it and send it again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={async () => {
                try {
                  await owner(`/api/admin/drafts/${d.id}`, { method: "DELETE" });
                  await refresh();
                  go(tabHref("drafts"), { replace: true });
                  toast.success("Draft deleted");
                } catch (e) {
                  toast.error("Not deleted", { description: said(e) });
                }
              }}
            >
              Delete draft
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Changes({ of }: { of: DraftDetail["changed"] }) {
  if (!of)
    return (
      <Fold title="What changed" summary="First version" line>
        <p className="text-[14px] text-ink-secondary">Nothing to compare with: it hasn’t been published before.</p>
      </Fold>
    );
  const all = (
    [
      ["Changed", of.changed],
      ["Added", of.added],
      ["Removed", of.removed],
    ] as const
  ).filter(([, files]) => files.length);
  const n = all.reduce((sum, [, files]) => sum + files.length, 0);
  return (
    <Fold title="What changed" summary={n ? plural(n, "file") : "no files"} line>
      <div className="grid gap-3 text-[13px]">
        {!n && <p className="text-[14px] text-ink-secondary">The files are the same as the published ones.</p>}
        {all.map(([word, files]) => (
          <div key={word}>
            <p className="mb-1 text-ink-muted">{word}</p>
            <ul className="grid max-h-56 gap-1.5 overflow-y-auto font-mono break-all text-ink-secondary">
              {files.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Fold>
  );
}

function PublishDialog({
  open,
  onOpenChange,
  draft: d,
  name,
  accepted,
  before,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  draft: DraftDetail;
  name: string;
  accepted: boolean;
  /** Saves the last words typed. */
  before: () => Promise<void>;
}) {
  const [mine, setMine] = useState([false, false]);
  const [errorsToo, setErrorsToo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const [was, setWas] = useState(open);
  if (open !== was) {
    setWas(open);
    if (open) {
      setMine([false, false]);
      setErrorsToo(accepted);
      setWrong(null);
    }
  }
  const publish = async () => {
    setBusy(true);
    setWrong(null);
    try {
      await before();
      const done = await confirmed<{ slug: string }>("publish", d.id, `/api/admin/drafts/${d.id}/publish`, {
        mine: true,
        clean: true,
        errors: d.errors,
      });
      if (!done) return;
      await refresh();
      onOpenChange(false);
      go(`/d/${done.slug}`, { replace: true });
      toast.success(`${name} is in the library`);
    } catch (e) {
      setWrong(`${passkeySaid(e)} The draft is as it was.`);
    } finally {
      setBusy(false);
    }
  };
  const checks: [string, boolean, (on: boolean) => void][] = [
    ["I made this and may share it.", mine[0], (on) => setMine([on, mine[1]])],
    ["Nobody else’s brand, picture or design is in it.", mine[1], (on) => setMine([mine[0], on])],
    ...(d.errors
      ? ([[`It goes out with ${plural(d.errors, "error")} from the design check.`, errorsToo, setErrorsToo]] as [
          string,
          boolean,
          (on: boolean) => void,
        ][])
      : []),
  ];
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Publish {name}?</DialogTitle>
          <DialogDescription>Everyone can see it. People with an account can copy it.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1">
          {checks.map(([text, on, change]) => (
            <label key={text} className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] text-ink">
              <Checkbox checked={on} onCheckedChange={(c) => change(c === true)} />
              {text}
            </label>
          ))}
        </div>
        {wrong && (
          <p role="alert" className="text-[14px] text-danger">
            {wrong}
          </p>
        )}
        <DialogFooter>
          <Button variant="secondary" className="max-sm:h-11" disabled={busy} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            className="min-w-[190px] max-sm:h-11"
            disabled={!checks.every(([, on]) => on) || busy}
            onClick={() => void publish()}
          >
            {busy ? <Working /> : <Fingerprint />} {busy ? "Waiting for your passkey" : "Publish with passkey"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
