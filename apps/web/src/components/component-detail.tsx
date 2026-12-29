"use client";

// The page of a component saved with its code (type `component`, docs/component-store-plan.md Phase 3). Design
// session 118304e2, version 3 "Today's layout, component stage", approved by the owner: the visual types' grid kept,
// with a stage holding Preview / Code tabs and Install in the main column, and Review and Used in at the top of the
// side panel. The code is read-only: PIVOT keeps it as fetched. Declutter (direction C "Inspector", 2026-11-25): Install
// is a third tab, the stage loses the overlay that repeated a header action, and the side panel's rows are rendered
// by resource-detail.tsx's inspector from the parts exported here.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Ban,
  Braces,
  Bug,
  ExternalLink,
  Eye,
  FileCode,
  Image as ImageIcon,
  ImageOff,
  Play,
  ShieldCheck,
  ShieldQuestion,
  Smartphone,
  SquareDashed,
  Type,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, useId, useRef, useState } from "react";
import { toast } from "sonner";
import type { ComponentFile, ComponentMeta, DesignSessionDTO } from "@pivot/core/types";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  baseName,
  CHIP,
  CodeView,
  BuildFailed,
  buildsWhere,
  CopyButton,
  LivePreview,
  STAGE,
  STAGE_H,
  BuildButton,
  BuildItem,
  type BuildAction,
  StageEmpty,
  StageTabs,
  StageTools,
  useReducedMotion,
} from "@/components/code-stage";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, assetUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

export const componentMeta = (meta: Record<string, unknown>) => (meta?.component ?? null) as ComponentMeta | null;

const date = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

type ComponentTab = "preview" | "code" | "install";

/** The tab, file and line on show live in the URL (`?tab=code&file=…&line=…`), so a flag can open them. */
function useComponentView(c: ComponentMeta) {
  const params = useSearchParams();
  const asked = params.get("tab");
  const tab: ComponentTab = asked === "code" || asked === "install" ? asked : "preview";
  const files = orderedFiles(c.files);
  const file = files.find((f) => f.path === params.get("file"))?.path ?? files[0]?.path ?? "";
  const line = Number(params.get("line")) || 0;
  // the native history API: Next keeps useSearchParams in step, with no server round trip (the tabs switch at once)
  const go = (next: { tab?: ComponentTab; file?: string; line?: number }) => {
    const sp = new URLSearchParams(window.location.search);
    const t = next.tab ?? tab;
    if (t !== "preview") sp.set("tab", t);
    else sp.delete("tab");
    sp.delete("line");
    if (next.file !== undefined) sp.set("file", next.file);
    if (next.line) sp.set("line", String(next.line));
    if (t !== "code") sp.delete("file");
    const q = sp.toString();
    window.history.replaceState(null, "", q ? `${window.location.pathname}?${q}` : window.location.pathname);
  };
  return { tab, file, line, files, go };
}

const ROLE_ORDER = { component: 0, demo: 1, support: 2 } as const;
const ROLE_LABEL = { component: "Component", demo: "Demo", support: "Support" } as const;
const orderedFiles = (files: ComponentFile[]) =>
  [...files].sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.path.localeCompare(b.path));

// ---- review state --------------------------------------------------------------------------------------------

type Tone = "ok" | "warn" | "bad" | "none";
const TONE_TEXT: Record<Tone, string> = {
  ok: "text-success",
  warn: "text-warning",
  bad: "text-danger",
  none: "text-ink-muted",
};

export function reviewState(c: ComponentMeta): { tone: Tone; icon: LucideIcon; label: string; short: string } {
  const r = c.review;
  if (!r) return { tone: "none", icon: ShieldQuestion, label: "Not reviewed yet", short: "Not reviewed" };
  if (r.codeSha256 !== c.codeSha256)
    return { tone: "warn", icon: AlertTriangle, label: "Reviewed an older version", short: "Review again" };
  if (r.verdict === "clean") return { tone: "ok", icon: ShieldCheck, label: "Clean", short: "Clean" };
  if (r.verdict === "concerns_accepted")
    return { tone: "warn", icon: AlertTriangle, label: "Built with concerns accepted", short: "Concerns accepted" };
  return { tone: "bad", icon: XCircle, label: "Rejected: don’t build", short: "Rejected" };
}

/** The review as a small chip: icon and word, never colour alone. */
export function ReviewChip({ c, className }: { c: ComponentMeta; className?: string }) {
  const s = reviewState(c);
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full bg-ink/8 px-2.5 text-xs font-medium",
        TONE_TEXT[s.tone],
        className,
      )}
    >
      <s.icon className="size-3.5" aria-hidden />
      {s.tone === "ok" ? "Review: clean" : s.short}
    </span>
  );
}

export function licenceText(c: ComponentMeta) {
  return c.licence.spdx || c.licence.name || null;
}

// ---- main column: stage, code, install -----------------------------------------------------------------------

/**
 * PIVOT's own live preview when it has one (the preview origin), else 21st's image or video by link. A cloud build
 * also brings PIVOT's recording (SPEC §21): a video at 1440×900 and a phone screenshot at 390 px, shown in the same frame.
 */
function Stage({ c, id, title, onShowCode }: { c: ComponentMeta; id: string; title: string; onShowCode: () => void }) {
  // the last good build keeps showing while a new one runs or after one fails
  const live = c.preview?.sha256 ? c.preview : null;
  const recording = live?.recording ?? null;
  const has21st = !!(c.previewImageUrl || c.videoUrl);
  const [mode, setMode] = useState<"live" | "21st" | "recording">("live");
  const build = useBuild(c, id);
  const canBuild = !rejectedNow(c);
  const notes = <BuildNotes c={c} />;
  const showLive = live && (
    <Button variant="secondary" size="sm" onClick={() => setMode("live")}>
      <Eye /> Show live preview
    </Button>
  );
  if (live && recording && mode === "recording") {
    return (
      <div>
        <RecordingStage recording={recording} title={title} extra={showLive} />
        <p className="mt-2 text-xs text-ink-subtle">PIVOT’s recording, made on GitHub Actions with no network.</p>
        {notes}
      </div>
    );
  }
  if (live && (mode !== "21st" || !has21st)) {
    return (
      <div>
        <LivePreview
          id={id}
          sha256={live.sha256!}
          title={title}
          centre
          menu={
            (canBuild || recording || has21st) && (
              <>
                {canBuild && <BuildItem build={build} />}
                {recording && (
                  <DropdownMenuItem onSelect={() => setMode("recording")}>
                    <Play /> Play recording
                  </DropdownMenuItem>
                )}
                {has21st && (
                  <DropdownMenuItem onSelect={() => setMode("21st")}>
                    <ImageIcon /> Show 21st’s preview
                  </DropdownMenuItem>
                )}
              </>
            )
          }
        />
        <p className="mt-2 text-xs text-ink-subtle">
          PIVOT’s live preview, running on its own origin with no network.
          {live.builtFrom && live.builtFrom !== c.codeSha256 && " Built from earlier code."}
        </p>
        {notes}
        {live.recordError && !recording && (
          <p className="mt-1 line-clamp-2 text-xs text-ink-subtle" title={live.recordError}>
            No recording this time: {live.recordError}
          </p>
        )}
      </div>
    );
  }
  return (
    <div>
      <ImageStage
        c={c}
        title={title}
        onShowCode={onShowCode}
        build={canBuild ? build : null}
        extra={showLive ?? (canBuild && <BuildButton build={build} />)}
      />
      {has21st && (
        <p className="mt-2 text-xs text-ink-subtle">
          Preview from 21st.dev, shown by its link.
          {!live && " Build preview makes PIVOT’s own live one."}
        </p>
      )}
      {notes}
    </div>
  );
}

/**
 * PIVOT's recording of its build: the video (muted, looping, still when the visitor asks for reduced motion), or the
 * phone screenshot at its own 390 px width in a window that scrolls. Both are PIVOT's assets, served by its asset route.
 */
function RecordingStage({
  recording,
  title,
  extra,
}: {
  recording: NonNullable<NonNullable<ComponentMeta["preview"]>["recording"]>;
  title: string;
  extra: React.ReactNode;
}) {
  const [phone, setPhone] = useState(false);
  const reduced = useReducedMotion();
  return (
    <div className="relative rounded-[14px] bg-surface p-3">
      {phone ? (
        <div
          key="phone"
          tabIndex={0}
          role="region"
          aria-label="Phone screenshot, scrolls"
          className={cn("overflow-y-auto overscroll-contain rounded-[10px] bg-canvas", STAGE)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- PIVOT's own screenshot, served by its asset route */}
          <img
            src={assetUrl(recording.mobile)}
            alt={`${title} at phone width (390 px)`}
            className="mx-auto block h-auto w-full max-w-[390px]"
          />
        </div>
      ) : (
        <video
          key="video"
          src={assetUrl(recording.video)}
          poster={assetUrl(recording.desktop)}
          className={cn("block rounded-[10px] bg-canvas object-contain", STAGE)}
          controls
          muted
          playsInline
          loop
          autoPlay={!reduced}
          aria-label={`PIVOT’s recording of ${title}`}
        />
      )}
      <StageTools>
        {extra}
        <Button variant="secondary" size="sm" onClick={() => setPhone((v) => !v)}>
          {phone ? <Play /> : <Smartphone />} {phone ? "Play recording" : "Phone"}
        </Button>
      </StageTools>
    </div>
  );
}

const rejectedNow = (c: ComponentMeta) => c.review?.verdict === "rejected" && c.review.codeSha256 === c.codeSha256;

/**
 * Build preview: installs the component's npm packages from registry.npmjs.org (install scripts off) and bundles it, on
 * GitHub Actions when cloud builds are set up, else on this machine. A save with new code starts one by itself. Never
 * offered for a rejected component; off while a build runs.
 */
function useBuild(c: ComponentMeta, id: string): BuildAction {
  const qc = useQueryClient();
  const [asking, setAsking] = useState(false);
  const start = async () => {
    setAsking(true);
    try {
      await api(`/api/components/${id}/preview`, { method: "POST" });
      await qc.invalidateQueries({ queryKey: ["resource", id] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The build couldn’t start.");
    } finally {
      setAsking(false);
    }
  };
  return {
    start,
    building: c.preview?.status === "building",
    asking,
    built: !!c.preview?.sha256,
    title:
      "Installs its npm packages from registry.npmjs.org (install scripts off) and bundles it: on GitHub Actions when cloud builds are set up, else on this machine",
  };
}

function BuildNotes({ c }: { c: ComponentMeta }) {
  const p = c.preview;
  if (p?.status === "building")
    return (
      <p role="status" className="mt-1 text-xs text-ink-muted">
        Building the preview {buildsWhere(p.runner)}: installing its npm packages from registry.npmjs.org with install
        scripts off, then bundling it…
      </p>
    );
  if (p?.status === "failed") return <BuildFailed error={p.error} />;
  return null;
}

function OpenOn21st({ c }: { c: ComponentMeta }) {
  return (
    <Button variant="secondary" size="xs" asChild>
      <a href={c.pageUrl} target="_blank" rel="noopener noreferrer">
        <ExternalLink /> Open on 21st.dev<span className="sr-only"> (opens in a new tab)</span>
      </a>
    </Button>
  );
}

function ImageStage({
  c,
  title,
  onShowCode,
  build,
  extra,
}: {
  c: ComponentMeta;
  title: string;
  onShowCode: () => void;
  build: BuildAction | null;
  extra?: React.ReactNode;
}) {
  const [video, setVideo] = useState(false);
  const [failed, setFailed] = useState(false);
  const reduced = useReducedMotion();
  // Open on 21st.dev is in the header's "More actions"; the empty states keep it, where it is the way forward
  const open = <OpenOn21st c={c} />;
  if (!c.previewImageUrl && !c.videoUrl) {
    return (
      <StageEmpty title="No preview saved" body="21st gave no preview image for this component.">
        {build && <BuildButton build={build} size="xs" />}
        <Button variant="secondary" size="xs" onClick={onShowCode}>
          <FileCode /> Show code
        </Button>
        {open}
      </StageEmpty>
    );
  }
  if (failed && !video && !c.videoUrl) {
    return (
      <StageEmpty title="Preview couldn’t load" body="21st.dev didn’t answer for its preview image.">
        <Button variant="secondary" size="xs" onClick={onShowCode}>
          <FileCode /> Show code
        </Button>
        {open}
      </StageEmpty>
    );
  }
  return (
    <div className="relative rounded-[14px] bg-surface p-3">
      {video && c.videoUrl ? (
        <video
          key="video"
          src={c.videoUrl}
          poster={c.previewImageUrl}
          className={cn("block rounded-[10px] bg-canvas object-contain", STAGE)}
          controls
          muted
          playsInline
          loop
          autoPlay={!reduced}
          aria-label={`Preview video of ${title}`}
        />
      ) : failed || !c.previewImageUrl ? (
        <div className={cn("grid place-items-center rounded-[10px] bg-canvas p-6 text-center", STAGE_H)}>
          <p className="text-sm text-ink-muted">
            <ImageOff className="mx-auto mb-2 size-5 text-ink-subtle" aria-hidden />
            {failed ? "The preview image couldn’t load." : "No preview image saved."} The video may still play.
          </p>
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- 21st's preview, shown by its link (never copied)
        <img
          src={c.previewImageUrl}
          alt={`Preview of ${title}`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={cn("block rounded-[10px] bg-canvas object-contain", STAGE)}
        />
      )}
      <StageTools>
        {extra}
        {c.videoUrl && (
          <Button variant="secondary" size="sm" onClick={() => setVideo((v) => !v)}>
            <Play /> {video ? "Show image" : "Play video"}
          </Button>
        )}
      </StageTools>
    </div>
  );
}

// The key's placeholder in the install command, with the query parameter that carries it.
const KEY_PARAM = /([?&]api_key=)\$API_KEY_21ST/;

/**
 * The install command, with `?api_key=$API_KEY_21ST` shown as a short "api key" chip. The real text stays in the DOM
 * (screen-reader only) and the chip is not selectable, so a selection copies exactly what Copy command copies.
 */
function InstallCommand({ command, codeRef }: { command: string; codeRef: React.RefObject<HTMLElement | null> }) {
  const m = command.match(KEY_PARAM);
  if (!m || m.index === undefined)
    return (
      <code
        ref={codeRef}
        className="min-w-0 flex-1 pt-0.5 font-mono text-[12.5px] leading-relaxed break-all text-ink-secondary"
      >
        {command.split("$API_KEY_21ST").map((p, i, all) => (
          <Fragment key={i}>
            {p}
            {i < all.length - 1 && (
              <span className="rounded-[6px] bg-surface px-1.5 py-px text-ink">$API_KEY_21ST</span>
            )}
          </Fragment>
        ))}
      </code>
    );
  const before = command.slice(0, m.index);
  const after = command.slice(m.index + m[0].length);
  return (
    <code
      ref={codeRef}
      className="min-w-0 flex-1 pt-0.5 font-mono text-[12.5px] leading-relaxed break-all text-ink-secondary"
    >
      {before}
      <span className="sr-only">{m[0]}</span>
      <span
        aria-hidden
        title={`${m[0]}: the copied command carries this placeholder`}
        className="mx-0.5 rounded-[6px] bg-surface px-1.5 py-px text-ink select-none"
      >
        ?api_key=…
      </span>
      {after}
    </code>
  );
}

function InstallPanel({ c }: { c: ComponentMeta }) {
  const cmdRef = useRef<HTMLElement>(null);
  const promptRef = useRef<HTMLPreElement>(null);
  const headingId = useId();
  const select = (ref: React.RefObject<HTMLElement | null>) => {
    const r = document.createRange();
    if (!ref.current) return;
    r.selectNodeContents(ref.current);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(r);
  };
  return (
    <section aria-labelledby={headingId} className="space-y-3 rounded-[14px] bg-surface p-4">
      <h2 id={headingId} className="sr-only">
        Install
      </h2>
      {c.installCommand ? (
        <>
          <div className="flex items-start gap-2 rounded-[10px] bg-surface-raised py-2 pr-2 pl-3">
            <InstallCommand command={c.installCommand} codeRef={cmdRef} />
            <CopyButton
              text={c.installCommand}
              label="Copy command"
              name="install command"
              selectOnFail={() => select(cmdRef)}
            />
          </div>
          <p className="text-xs text-ink-subtle">
            The copied command holds{" "}
            <span className="rounded-[6px] bg-surface-raised px-1.5 font-mono text-ink">$API_KEY_21ST</span>: replace it
            with your 21st API key, or skip the install and copy the files: PIVOT holds them, so no 21st retrieval is
            spent.
          </p>
        </>
      ) : (
        <p className="text-sm text-ink-muted">No install command saved: copy the files from Code.</p>
      )}
      {(c.npmDependencies.length > 0 || c.registryDependencies.length > 0) && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Dependencies">
          {c.npmDependencies.map((d) => (
            <li key={d.name} className={CHIP}>
              <span className="font-normal text-ink-secondary">npm</span> {d.name}
              {d.version && <span className="font-mono font-normal text-ink-muted">{d.version}</span>}
            </li>
          ))}
          {c.registryDependencies.map((d) => (
            <li key={d} className={cn(CHIP, "max-w-full")}>
              <span className="font-normal text-ink-secondary">registry</span> <span className="truncate">{d}</span>
            </li>
          ))}
        </ul>
      )}
      {c.prompt && (
        <div className="space-y-2 rounded-[10px] bg-surface-raised py-2 pr-2 pl-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-medium text-ink-secondary">21st’s prompt</h3>
            <CopyButton
              text={c.prompt}
              label="Copy prompt"
              name="21st’s integration prompt"
              selectOnFail={() => select(promptRef)}
            />
          </div>
          <pre
            ref={promptRef}
            tabIndex={0}
            aria-label="21st’s integration prompt"
            className="max-h-80 overflow-auto rounded-[6px] font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap text-ink-secondary focus-visible:outline-2 focus-visible:outline-accent-text"
          >
            {c.prompt}
          </pre>
        </div>
      )}
    </section>
  );
}

function RejectedBanner({ c }: { c: ComponentMeta }) {
  const r = c.review!;
  const n = c.scan?.flags?.length ?? 0;
  return (
    <div role="note" className="flex gap-3 rounded-[14px] bg-surface p-4 text-danger">
      <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p className="text-sm text-ink-secondary">
        <span className="block font-medium text-danger">Rejected on {date(r.reviewedAt)}: don’t build it</span>
        {r.notes}
        {n > 0 && ` (${n} ${n === 1 ? "flag" : "flags"} in PIVOT’s scan.)`} It stays saved so it isn’t fetched again by
        mistake.
      </p>
    </div>
  );
}

export const TAB_CLASS =
  "px-4 focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-accent-text";
const PANEL_CLASS = "motion-safe:animate-in motion-safe:duration-150 motion-safe:fade-in-0";

/** The main column: Preview / Code / Install over one stage. */
export function ComponentMain({ c, id, title }: { c: ComponentMeta; id: string; title: string }) {
  const view = useComponentView(c);
  const rejected = c.review?.verdict === "rejected" && c.review.codeSha256 === c.codeSha256;
  return (
    <div className="min-w-0 space-y-4">
      <Tabs value={view.tab} onValueChange={(t) => view.go({ tab: t as ComponentTab })} className="gap-3">
        <StageTabs
          list={
            <TabsList aria-label="Preview, code or install" className="max-sm:w-full">
              <TabsTrigger value="preview" className={TAB_CLASS}>
                Preview
              </TabsTrigger>
              <TabsTrigger value="code" className={TAB_CLASS}>
                Code
              </TabsTrigger>
              <TabsTrigger value="install" className={TAB_CLASS}>
                Install
              </TabsTrigger>
            </TabsList>
          }
        >
          <TabsContent value="preview" tabIndex={-1} className={PANEL_CLASS}>
            <Stage c={c} id={id} title={title} onShowCode={() => view.go({ tab: "code" })} />
          </TabsContent>
          <TabsContent value="code" tabIndex={-1} className={cn("rounded-[14px] bg-surface p-4", PANEL_CLASS)}>
            <CodeView
              files={view.files}
              file={view.file}
              line={view.line}
              onFile={(file) => view.go({ tab: "code", file })}
              roleLabel={(role) => ROLE_LABEL[role as keyof typeof ROLE_LABEL] ?? role}
            />
          </TabsContent>
          <TabsContent value="install" tabIndex={-1} className={PANEL_CLASS}>
            <InstallPanel c={c} />
          </TabsContent>
        </StageTabs>
      </Tabs>
      {rejected && <RejectedBanner c={c} />}
    </div>
  );
}

// ---- inspector rows: review, used in, about --------------------------------------------------------------------

/** The Review row's one-line summary: the verdict with its icon, and the scan's flag count. */
export function ReviewSummary({ c }: { c: ComponentMeta }) {
  const s = reviewState(c);
  const n = c.scan?.flags?.length ?? 0;
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <s.icon className={cn("size-3.5 shrink-0", TONE_TEXT[s.tone])} aria-hidden />
      <span className={cn("truncate", TONE_TEXT[s.tone])}>{s.short}</span>
      {n > 0 && <span className="shrink-0 text-warning">· {n === 1 ? "1 flag" : `${n} flags`}</span>}
    </span>
  );
}

/** The verdict's notes, often a long paragraph: four lines until you ask for all of it. */
function ReviewNotes({ children, long }: { children: React.ReactNode; long: boolean }) {
  const [all, setAll] = useState(false);
  const id = useId();
  return (
    <>
      <span id={id} className={cn("block", long && !all && "line-clamp-4")}>
        {children}
      </span>
      {long && (
        <Button
          variant="ghost"
          size="xs"
          className="-ml-2.5 text-accent-text"
          aria-expanded={all}
          aria-controls={id}
          onClick={() => setAll((a) => !a)}
        >
          {all ? "Show less" : "Show all"}
        </Button>
      )}
    </>
  );
}

/** The Review row: the verdict, PIVOT's scan and its flags (each opens the Code tab at its line), and the hosts. */
export function ComponentReview({ c }: { c: ComponentMeta }) {
  const view = useComponentView(c);
  const s = reviewState(c);
  const r = c.review;
  const flags = c.scan?.flags ?? [];
  const inFiles = new Set(c.files.map((f) => f.path));
  const notesLong = !!r && r.codeSha256 === c.codeSha256 && `${r.notes} ${r.userWords ?? ""}`.length > 220;
  return (
    <>
      <div className={cn("flex gap-2.5 rounded-[10px] bg-surface-raised p-3", TONE_TEXT[s.tone])}>
        <s.icon className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div className="min-w-0 text-sm text-ink-secondary">
          <span className={cn("block font-medium", TONE_TEXT[s.tone])}>{s.label}</span>
          {!r ? (
            <>
              {c.status === "built" ? "Built" : "Fetched"} {date(c.fetchedAt)}. The agent reviews the code before the
              first edit to a project.
            </>
          ) : r.codeSha256 !== c.codeSha256 ? (
            <>
              The last review ({r.verdict.replace("_", " ")}, {date(r.reviewedAt)}) was for earlier code; review it
              again before the next build.
            </>
          ) : (
            <ReviewNotes long={notesLong}>
              {date(r.reviewedAt)}: {r.notes}
              {r.userWords && (
                <>
                  {" "}
                  You said: <q className="text-ink">{r.userWords}</q>
                </>
              )}
            </ReviewNotes>
          )}
        </div>
      </div>
      <h3 className="pt-1 text-xs text-ink-subtle">
        PIVOT’s scan · {flags.length ? `${flags.length} ${flags.length === 1 ? "flag" : "flags"}` : "found nothing"}
      </h3>
      {flags.length > 0 && (
        <ul className="space-y-1.5">
          {flags.slice(0, 50).map((f, i) => (
            <li
              key={i}
              className="grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-0.5 rounded-[10px] bg-surface-raised p-2.5"
            >
              <span className={cn(CHIP, "h-5 px-2")}>{f.kind}</span>
              <span className="min-w-0 text-[13px] break-words text-ink">{f.what}</span>
              <span className="col-start-2 min-w-0 font-mono text-xs break-all text-ink-muted">
                {inFiles.has(f.file) && f.line ? (
                  <button
                    type="button"
                    className="text-accent-text hover:underline"
                    onClick={() => view.go({ tab: "code", file: f.file, line: f.line })}
                    aria-label={`Open ${f.file} at line ${f.line}`}
                  >
                    {baseName(f.file)}:{f.line}
                  </button>
                ) : (
                  <span>{f.file}</span>
                )}
                {f.excerpt && <> · {f.excerpt}</>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {flags.length > 50 && <p className="text-xs text-ink-subtle">…and {flags.length - 50} more.</p>}
      {c.scan?.hosts?.length > 0 && (
        <p className="text-xs text-ink-subtle">
          Hosts named in the code: <span className="break-all text-ink-muted">{c.scan.hosts.join(", ")}</span>
        </p>
      )}
    </>
  );
}

/** One row per session or project, newest first, with its latest status. */
function usedInRows(c: ComponentMeta) {
  const rows = new Map<string, (typeof c.origins)[number]>();
  for (const o of [...c.origins].reverse()) {
    const key = o.sessionId ?? `project:${o.project ?? ""}`;
    if (!rows.has(key)) rows.set(key, o);
  }
  return [...rows.values()].filter((o) => o.sessionId || o.project).slice(0, 10);
}

/** The Used in row's summary: how many sessions or projects. */
export function usedInSummary(c: ComponentMeta) {
  const n = usedInRows(c).length;
  return n === 0 ? "Not used yet" : n === 1 ? "1 place" : `${n} places`;
}

export function ComponentUsedIn({ c }: { c: ComponentMeta }) {
  const { data } = useQuery({
    queryKey: ["design-sessions"],
    queryFn: () => api<{ sessions: DesignSessionDTO[] }>("/api/design/sessions?limit=200"),
    staleTime: 60_000,
  });
  const titles = new Map((data?.sessions ?? []).map((s) => [s.id, s.title]));
  const list = usedInRows(c);
  return list.length === 0 ? (
    <p className="text-sm text-ink-muted">Not used yet.</p>
  ) : (
    <ul className="space-y-1.5">
      {list.map((o, i) => (
        <li key={i} className="rounded-[10px] bg-surface-raised p-2.5 text-sm text-ink-secondary">
          {o.sessionId ? (
            <Link href={`/design/${o.sessionId}`} className="text-accent-text hover:underline">
              {titles.get(o.sessionId) ?? "Design session"}
            </Link>
          ) : (
            <span className="text-ink">{o.project}</span>
          )}
          {o.candidateN && <> · picked as #{o.candidateN}</>}
          <span className="block text-xs text-ink-subtle">
            {o.status === "built" ? `Built${o.project ? ` in ${o.project}` : ""}` : "Fetched, not built"} ·{" "}
            {date(o.savedAt)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The About row's summary: the author, and the licence (a warning when unknown). */
export function ComponentAboutSummary({ c }: { c: ComponentMeta }) {
  const licence = licenceText(c);
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span className="truncate">@{c.author.username}</span>
      {licence ? (
        <span className="shrink-0">· {licence}</span>
      ) : (
        <span className="inline-flex shrink-0 items-center gap-1 text-warning">
          · <AlertTriangle className="size-3.5" aria-hidden /> Licence unknown
        </span>
      )}
    </span>
  );
}

/** Where it came from, in the About row: the facts PIVOT keeps, read-only (its 21st id and fetch date are in
 * Technical details). */
export function ComponentFacts({ c }: { c: ComponentMeta }) {
  const licence = licenceText(c);
  const read = {
    "21st_result": "from 21st",
    component_page: "read on the component’s page",
    user: "given by you",
    unknown: "",
  }[c.licence.source];
  return (
    <dl className="grid grid-cols-[72px_1fr] gap-x-3 gap-y-2 text-sm">
      <dt className="text-ink-subtle">Original</dt>
      <dd className="min-w-0 break-all">
        <a href={c.pageUrl} target="_blank" rel="noopener noreferrer" className="text-accent-text hover:underline">
          {c.pageUrl.replace(/^https:\/\/(www\.)?/, "")}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </dd>
      <dt className="text-ink-subtle">Author</dt>
      <dd className="min-w-0 text-ink-secondary">
        {c.author.name && `${c.author.name} `}
        <span className="font-mono">@{c.author.username}</span>
      </dd>
      <dt className="text-ink-subtle">Licence</dt>
      <dd className="min-w-0 text-ink-secondary">
        {licence ?? <span className="text-warning">Unknown: check before you ship it</span>}
        {licence && read && <span className="text-ink-subtle"> · {read}</span>}
      </dd>
    </dl>
  );
}

// ---- Preview check (design session 877495cf, version 3 "Inspector row, dialog", approved by the owner 2026-12-09) ----

type Fidelity = NonNullable<NonNullable<ComponentMeta["preview"]>["fidelity"]>;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** How many separate things the check found: each class, variable, refused request and error, and an empty render. */
function signalCount(s: Fidelity["signals"]) {
  return (
    (s.empty ? 1 : 0) +
    s.errors.length +
    s.blocked.reduce((a, b) => a + b.count, 0) +
    s.unstyled.length +
    s.undefinedVars.length
  );
}

/**
 * The check's row in the inspector: shown only when PIVOT's check of the current build found something (verdict
 * `check`), and hidden while a new build runs or after one failed (its result would be the old build's).
 */
export function PreviewCheckRow({ c }: { c: ComponentMeta }) {
  const p = c.preview;
  const f = p?.fidelity;
  const id = useId();
  if (!p?.sha256 || !f || f.verdict !== "check" || p.status === "building" || p.status === "failed") return null;
  const n = signalCount(f.signals) || f.reasons.length;
  return (
    <Dialog>
      <div role="note" className="flex items-center gap-2 rounded-[14px] bg-surface py-1.5 pr-1.5 pl-4 text-[13px]">
        <AlertTriangle className="size-3.5 shrink-0 text-warning" aria-hidden />
        <span id={id} className="min-w-0 flex-1 text-ink-secondary">
          <span className="block">May differ from 21st’s preview</span>
          {n > 0 && <span className="block text-ink-muted">{plural(n, "signal")}</span>}
        </span>
        <DialogTrigger asChild>
          <Button variant="ghost" size="xs" className="shrink-0 text-accent-text max-sm:h-11" aria-describedby={id}>
            Compare
          </Button>
        </DialogTrigger>
      </div>
      <PreviewCheckDialog f={f} />
    </Dialog>
  );
}

const SLOT = "w-full rounded-[10px] bg-surface-raised";

/** One of the two pictures, with its caption above; a missing or broken picture keeps its slot and says why. */
function CheckPicture({
  src,
  label,
  from,
  alt,
  missing,
  ratio,
}: {
  src?: string;
  label: string;
  from: string;
  alt: string;
  missing: string;
  ratio: string;
}) {
  const [broken, setBroken] = useState(false);
  return (
    <figure className="m-0 min-w-0">
      <figcaption className="mb-1.5 text-[13px] font-medium text-ink-secondary">
        {label} <span className="font-normal text-ink-muted">· {from}</span>
      </figcaption>
      {src && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- PIVOT's own copies, served by its asset route
        <img
          src={src}
          alt={alt}
          onError={() => setBroken(true)}
          style={{ aspectRatio: ratio }}
          className={cn(SLOT, "block object-contain")}
        />
      ) : (
        <div
          style={{ aspectRatio: ratio }}
          className={cn(SLOT, "grid place-items-center p-4 text-center text-[13px] text-ink-muted")}
        >
          {src ? "This picture couldn’t load." : missing}
        </div>
      )}
    </figure>
  );
}

const Name = ({ children }: { children: React.ReactNode }) => (
  <code className="inline-block max-w-full rounded-[6px] bg-surface px-1.5 py-px align-baseline font-mono text-xs break-all text-ink">
    {children}
  </code>
);

/** What the check found, from its signals, in a fixed order: empty render, errors, classes, variables, requests. */
function checkItems(f: Fidelity): { icon: LucideIcon; text: React.ReactNode }[] {
  const s = f.signals;
  const names = (list: string[]) =>
    list.map((x, i) => (
      <Fragment key={i}>
        {i > 0 && " "}
        <Name>{x}</Name>
      </Fragment>
    ));
  const out: { icon: LucideIcon; text: React.ReactNode }[] = [];
  if (s.empty) out.push({ icon: SquareDashed, text: "The preview rendered almost nothing." });
  if (s.errors.length)
    out.push({
      icon: Bug,
      text: (
        <>
          The page threw {plural(s.errors.length, "error")}: <Name>{s.errors[0]}</Name>
        </>
      ),
    });
  if (s.unstyled.length)
    out.push({
      icon: Type,
      text: (
        <>
          {plural(s.unstyled.length, "class", "classes")} produced no CSS: {names(s.unstyled)}
        </>
      ),
    });
  if (s.undefinedVars.length)
    out.push({
      icon: Braces,
      text: (
        <>
          {plural(s.undefinedVars.length, "CSS variable")} used but never defined: {names(s.undefinedVars)}
        </>
      ),
    });
  if (s.blocked.length) {
    const n = s.blocked.reduce((a, b) => a + b.count, 0);
    out.push({
      icon: Ban,
      text: (
        <>
          {plural(n, "request")} refused, since the preview has no network:{" "}
          {names(s.blocked.map((b) => (b.count > 1 ? `${b.host} (${b.count})` : b.host)))}
        </>
      ),
    });
  }
  // an older report with reasons but no signals PIVOT can list
  if (!out.length) for (const r of f.reasons) out.push({ icon: AlertTriangle, text: r });
  return out;
}

/** 21st's preview and PIVOT's screenshot of the build as checked, side by side, and what PIVOT noticed. */
function PreviewCheckDialog({ f }: { f: Fidelity }) {
  const ratio = f.reference ? `${f.reference.width} / ${f.reference.height}` : "16 / 10";
  const both = !f.images?.reference && !f.images?.pivot;
  const at = new Date(f.checkedAt);
  const checked = Number.isNaN(at.getTime())
    ? null
    : at.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
  const foot = [
    checked && `Checked ${checked}`,
    !both &&
      `${checked ? "both" : "Both"} pictures in the light theme, ${f.reference ? "at 21st’s picture size" : "at 1280 × 800"}, with no network.`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <DialogContent
      showCloseButton={false}
      className="max-h-[calc(100dvh-3rem)] content-start gap-0 overflow-y-auto max-sm:h-dvh max-sm:max-h-dvh max-sm:max-w-full max-sm:rounded-none sm:max-w-[min(1120px,calc(100%-3rem))]"
    >
      <div className="mb-4 flex items-start justify-between gap-3 max-sm:sticky max-sm:top-0 max-sm:z-10 max-sm:-mx-5 max-sm:-mt-5 max-sm:bg-surface-raised max-sm:px-5 max-sm:pt-5 max-sm:pb-3">
        <DialogTitle className="text-[22px] leading-tight tracking-[-0.02em]">Compare with 21st’s preview</DialogTitle>
        <DialogClose asChild>
          <Button variant="ghost" size="icon-sm" className="-mt-1 -mr-1 shrink-0 max-sm:size-11" aria-label="Close">
            <X />
          </Button>
        </DialogClose>
      </div>
      <DialogDescription className="sr-only">
        21st’s preview picture beside PIVOT’s screenshot of its build, then what PIVOT noticed.
      </DialogDescription>
      {!both && (
        <div className="grid gap-4 sm:grid-cols-2">
          <CheckPicture
            src={f.images?.reference && assetUrl(f.images.reference)}
            label="21st’s preview"
            from="from 21st.dev"
            alt="21st’s preview picture of the component. What PIVOT noticed is listed below."
            missing="21st had no preview picture to compare with."
            ratio={ratio}
          />
          <CheckPicture
            src={f.images?.pivot && assetUrl(f.images.pivot)}
            label="PIVOT’s build"
            from="as checked"
            alt="PIVOT’s screenshot of its build, as checked. What PIVOT noticed is listed below."
            missing="PIVOT couldn’t take its screenshot."
            ratio={ratio}
          />
        </div>
      )}
      <h3 className={cn("mb-2 text-base font-medium", !both && "mt-5")}>What PIVOT noticed</h3>
      <ul className="m-0 grid list-none gap-1.5 p-0">
        {checkItems(f).map(({ icon: Icon, text }, i) => (
          <li
            key={i}
            className="flex items-start gap-2.5 rounded-[10px] bg-surface-raised px-3 py-2 text-[13px] text-ink-secondary"
          >
            <Icon className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
            <span className="min-w-0 [overflow-wrap:anywhere]">{text}</span>
          </li>
        ))}
      </ul>
      {foot && <p className="mt-2.5 text-xs text-ink-subtle">{foot}</p>}
    </DialogContent>
  );
}
