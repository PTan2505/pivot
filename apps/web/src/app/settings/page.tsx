"use client";

import { Check, Copy, Eye, EyeOff, Pencil, RefreshCw, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  OTHER_TYPES,
  TAG_KIND_LABELS,
  TAG_KINDS,
  type CaptureSettings,
  type CaptureTheme,
  type DirectProviderInfo,
  type TagDTO,
} from "@pivot/core/types";
import { Working } from "@/components/brand";
import { BackupSection } from "@/components/backup-section";
import { PublicLibrarySection } from "@/components/public-library-section";
import { ConfirmButton } from "@/components/confirm-button";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import {
  api,
  keys,
  useCounts,
  useInvalidate,
  useSearchProviders,
  useSetShowOther,
  useSettings,
  useShowOther,
  useTags,
  useUiSettings,
} from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import { cn } from "@/lib/utils";

function Row({
  label,
  value,
  mono = true,
  children,
}: {
  label: string;
  value?: string;
  mono?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="grid items-start gap-1.5 border-b border-divider py-3.5 last:border-0 sm:grid-cols-[160px_1fr] sm:gap-4">
      <dt className="text-[14px] text-ink-muted">{label}</dt>
      <dd className="min-w-0 text-[14px]">
        {value && (
          <button
            type="button"
            onClick={() => copyText(value, "Copied")}
            className={cn("min-h-6 text-left hover:underline", mono && "font-mono text-[13px] break-all")}
          >
            {value}
          </button>
        )}
        {children}
      </dd>
    </div>
  );
}

function TagRow({ tag, siblings }: { tag: TagDTO; siblings: TagDTO[] }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(tag.name);
  // a rename onto another facet's name merges the two, which can't be undone: it asks first
  const [mergeInto, setMergeInto] = useState<TagDTO | null>(null);
  const renameButton = useRef<HTMLButtonElement>(null);
  const invalidate = useInvalidate();
  const stop = (keep: boolean) => {
    setEditing(false);
    if (!keep) setName(tag.name);
    requestAnimationFrame(() => renameButton.current?.focus());
  };
  const rename = async (to: string) => {
    try {
      await api(`/api/tags/${tag.id}`, { method: "PATCH", json: { name: to } });
      invalidate();
    } catch (err) {
      setName(tag.name);
      toast.error(err instanceof Error ? err.message : "Rename failed");
    }
  };
  const save = () => {
    if (!editing) return;
    const to = name.trim();
    if (!to || to === tag.name) return stop(false);
    const clash = siblings.find((t) => t.id !== tag.id && t.name.toLowerCase() === to.toLowerCase());
    setEditing(false);
    if (clash) return setMergeInto(clash);
    void rename(to).then(() => requestAnimationFrame(() => renameButton.current?.focus()));
  };
  return (
    <li className="group flex h-9 items-center gap-2 rounded-full px-3 text-[14px] hover:bg-surface-raised">
      {editing ? (
        <Input
          autoFocus
          aria-label={`New name for ${tag.name}`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              // else the same Enter presses the merge dialog's first button as it opens
              e.preventDefault();
              save();
            }
            if (e.key === "Escape") {
              e.preventDefault();
              stop(false);
            }
          }}
          className="h-7 text-[14px]"
        />
      ) : (
        <span className="truncate">{tag.name}</span>
      )}
      <span className="ml-auto font-mono text-[12px] text-muted-foreground tabular-nums">{tag.count}</span>
      <div className="flex opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
        <Button
          ref={renameButton}
          variant="ghost"
          size="icon-xs"
          aria-label={editing ? `Save the new name for ${tag.name}` : `Rename ${tag.name}`}
          // keep the field's blur from saving before the click does
          onMouseDown={(e) => editing && e.preventDefault()}
          onClick={() => (editing ? save() : setEditing(true))}
        >
          {editing ? <Check /> : <Pencil />}
        </Button>
        <ConfirmButton
          title={`Delete “${tag.name}”?`}
          description={tag.count ? `It is removed from ${tag.count} resource${tag.count > 1 ? "s" : ""}.` : undefined}
          confirmLabel="Delete"
          onConfirm={async () => {
            await api(`/api/tags/${tag.id}`, { method: "DELETE" });
            invalidate();
          }}
        >
          <Button variant="ghost" size="icon-xs" aria-label={`Delete ${tag.name}`} className="hover:text-destructive">
            <Trash2 />
          </Button>
        </ConfirmButton>
      </div>
      <AlertDialog
        open={!!mergeInto}
        onOpenChange={(open) => {
          if (open) return;
          setMergeInto(null);
          stop(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Merge “{tag.name}” into “{mergeInto?.name}”?
            </AlertDialogTitle>
            <AlertDialogDescription>
              “{mergeInto?.name}” already exists.{" "}
              {tag.count
                ? `Its ${tag.count} resource${tag.count > 1 ? "s get" : " gets"} “${mergeInto?.name}” instead, and “${tag.name}” is removed.`
                : `“${tag.name}” is removed.`}{" "}
              This can’t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const into = mergeInto;
                setMergeInto(null);
                if (into) void rename(into.name).then(() => toast.success(`Merged “${tag.name}” into “${into.name}”`));
              }}
            >
              Merge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function StorageRow() {
  const { data: s } = useSettings();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<"check" | "migrate" | null>(null);
  if (!s) return <Row label="Files" />;
  const { mode, target, files } = s.storage;
  const local = files.local;

  const check = async () => {
    setBusy("check");
    try {
      const r = await api<{ ms: number; target: string }>("/api/storage/check", { method: "POST" });
      toast.success(`Storage works · ${r.target} · ${r.ms} ms round trip`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Storage check failed");
    } finally {
      setBusy(null);
    }
  };
  const migrate = async () => {
    setBusy("migrate");
    try {
      const r = await api<{ moved: number; missing: string[] }>("/api/storage/migrate", { method: "POST" });
      toast.success(
        `Moved ${r.moved} file${r.moved === 1 ? "" : "s"} to R2${r.missing.length ? ` · ${r.missing.length} missing locally` : ""}`,
      );
      qc.invalidateQueries({ queryKey: ["settings"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Move failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Row label="Files" mono={false}>
      <div className="space-y-2">
        <div>{mode === "r2" ? "Cloudflare R2" : "This computer"}</div>
        <div className="font-mono text-xs break-all text-ink-subtle">{target}</div>
        <div className="text-xs text-ink-subtle">
          {(["r2", "local"] as const)
            .filter((k) => files[k])
            .map(
              (k) =>
                `${files[k]!.count} file${files[k]!.count === 1 ? "" : "s"} ${k === "r2" ? "in R2" : "on this computer"} (${formatSize(files[k]!.bytes)})`,
            )
            .join(" · ") || "No files yet."}
        </div>
        {mode === "local" && (
          <p className="text-xs text-ink-subtle">Add the R2 keys to .env to store files in Cloudflare instead.</p>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          <Button variant="secondary" size="sm" className="bg-surface-raised" onClick={check} disabled={!!busy}>
            {busy === "check" && <Working />} Test storage
          </Button>
          {mode === "r2" && !!local?.count && (
            <ConfirmButton
              title={`Move ${local.count} local file${local.count === 1 ? "" : "s"} to R2?`}
              description="Each file is uploaded to the bucket, then deleted from this computer."
              confirmLabel="Move to R2"
              onConfirm={migrate}
            >
              <Button size="sm" disabled={!!busy}>
                {busy === "migrate" && <Working />} Move local files to R2
              </Button>
            </ConfirmButton>
          )}
        </div>
      </div>
    </Row>
  );
}

const THEME_LABEL: Record<CaptureTheme, string> = { dark: "Dark", light: "Light", both: "Both (two captures)" };

/**
 * What PIVOT shows. "Other resource types" brings back everything outside design: the Knowledge and Skills sections,
 * their types in Add and ⌘K, and Export and Share package. ⌘K's "Show other resource types…" lands here (#other-types)
 * with focus on the checkbox.
 */
function LibrarySection() {
  const { data } = useUiSettings();
  const setShowOther = useSetShowOther();
  const { data: counts } = useCounts();
  const boxRef = useRef<HTMLButtonElement>(null);
  const [announce, setAnnounce] = useState("");
  const hiddenItems = counts ? OTHER_TYPES.reduce((n, t) => n + (counts[t] ?? 0), 0) : 0;
  useEffect(() => {
    if (data && window.location.hash === "#other-types") {
      boxRef.current?.scrollIntoView({ block: "center" });
      boxRef.current?.focus({ preventScroll: true });
    }
  }, [data]);
  const toggle = (on: boolean) =>
    setShowOther.mutate(on, {
      onSuccess: () => setAnnounce(on ? "Knowledge and Skills added to the navigation" : "Knowledge and Skills hidden"),
      onError: (err) => toast.error(err instanceof Error ? err.message : "Could not save the setting"),
    });
  return (
    <section id="library" className="scroll-mt-28 space-y-3">
      {/* the link other pages use for the "Other resource types" setting */}
      <span id="other-types" className="scroll-mt-28" />
      <div>
        <h2 className="text-[18px] leading-7 font-medium tracking-[-0.01em]">Library</h2>
        <p className="text-sm text-muted-foreground">What PIVOT shows. Nothing here deletes anything.</p>
      </div>
      <dl className="edge-light rounded-2xl plate px-5">
        <Row label="Other resource types">
          {data && (
            <label className="flex items-start gap-2">
              <Checkbox
                ref={boxRef}
                className="mt-0.5"
                checked={data.showOtherTypes}
                // aria-disabled, not disabled: a disabled control would drop keyboard focus while it saves
                aria-disabled={setShowOther.isPending || undefined}
                aria-describedby="other-types-help"
                onCheckedChange={(v) => !setShowOther.isPending && toggle(!!v)}
              />
              Show prompts, snippets, coding rules, checklists, MCP configs and skills
            </label>
          )}
          <p id="other-types-help" className="mt-1.5 text-xs text-muted-foreground">
            Adds Knowledge and Skills to the navigation, their types to Add and ⌘K, and Export and Share package to
            selections. Nothing is deleted while they are hidden.
            {hiddenItems > 0 && ` You have ${hiddenItems} of these ${hiddenItems === 1 ? "item" : "items"}.`}
          </p>
          <p role="status" aria-live="polite" className="sr-only">
            {announce}
          </p>
        </Row>
      </dl>
    </section>
  );
}

/** Defaults for server screenshots; each capture can still override them from the Retake menu or the extension. */
function CaptureSection() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["capture-settings"],
    queryFn: () => api<CaptureSettings>("/api/settings/capture"),
  });
  const save = async (patch: Partial<CaptureSettings>) => {
    try {
      const next = await api<CaptureSettings>("/api/settings/capture", { method: "PATCH", json: patch });
      qc.setQueryData(["capture-settings"], next);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the setting");
    }
  };
  return (
    <section id="capture" className="scroll-mt-28 space-y-3">
      <div>
        <h2 className="text-[18px] leading-7 font-medium tracking-[-0.01em]">Capture</h2>
        <p className="text-sm text-muted-foreground">
          Defaults for the screenshots PIVOT takes. The Retake menu and the extension can change them for one capture.{" "}
          <Link href="/captures" className="text-link">
            Open the capture queue
          </Link>
        </p>
      </div>
      <dl className="edge-light rounded-2xl plate px-5">
        <Row label="Colour scheme">
          {data && (
            <Select value={data.theme} onValueChange={(v) => save({ theme: v as CaptureTheme })}>
              <SelectTrigger className="w-56" aria-label="Colour scheme for captures">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(THEME_LABEL) as CaptureTheme[]).map((t) => (
                  <SelectItem key={t} value={t}>
                    {THEME_LABEL[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <p className="mt-1.5 text-xs text-muted-foreground">
            The page is asked for this scheme; a site that has only one look shows the same in both.
          </p>
        </Row>
        <Row label="Expand content">
          {data && (
            <label className="flex items-center gap-2">
              <Checkbox checked={data.expandContent} onCheckedChange={(v) => save({ expandContent: !!v })} /> Click
              “Load more” buttons before the full-page shot
            </label>
          )}
          <p className="mt-1.5 text-xs text-muted-foreground">
            Off by default. Scrolling still loads lazy images and infinite lists either way.
          </p>
        </Row>
      </dl>
    </section>
  );
}

/**
 * Hybrid search: the free public catalogs PIVOT searches directly. Each can be switched off; a catalog is downloaded on
 * first use and then at most once a day, or now with Refresh.
 */
function SearchSection() {
  const qc = useQueryClient();
  const { data: providers } = useSearchProviders();
  const [busy, setBusy] = useState<string | null>(null);
  const toggle = async (p: DirectProviderInfo, enabled: boolean) => {
    try {
      const next = await api<DirectProviderInfo[]>("/api/search/providers", {
        method: "PATCH",
        json: { id: p.id, enabled },
      });
      qc.setQueryData(keys.providers, next);
      qc.invalidateQueries({ queryKey: ["external-search"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the setting");
    }
  };
  const refresh = async (p: DirectProviderInfo) => {
    setBusy(p.id);
    try {
      const r = await api<{
        status: string;
        items: number;
        refreshed: boolean;
        message?: string;
        retryInMs?: number;
      }>("/api/search/providers/refresh", { method: "POST", json: { id: p.id } });
      if (r.status === "stale") toast.error(`Couldn’t update ${p.name}: ${r.message}. The previous copy is kept.`);
      else if (!r.refreshed)
        toast.info(
          `${p.name} was updated less than a minute ago, so it wasn’t downloaded again. Try again in ${Math.max(
            1,
            Math.ceil((r.retryInMs ?? 0) / 1000),
          )}s.`,
        );
      else toast.success(`${p.name} updated: ${r.items} components`);
      qc.invalidateQueries({ queryKey: keys.providers });
      qc.invalidateQueries({ queryKey: ["external-search"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not refresh the catalog");
    } finally {
      setBusy(null);
    }
  };
  return (
    <section id="search" className="scroll-mt-28 space-y-3">
      <div>
        <h2 className="text-[18px] leading-7 font-medium tracking-[-0.01em]">Search</h2>
        <p className="text-sm text-muted-foreground">
          Free public catalogs searched directly from the External scope. Searching happens on this computer, from
          memory; nothing you type is sent anywhere. The catalogs are kept in your Cloudflare R2 bucket (under{" "}
          <code className="font-mono text-xs">external-catalogs/</code>), not on this computer: each is read once after
          PIVOT starts and written at most once a day, which may add small R2 charges. Paid sources and other sites stay
          as links to their own search.
        </p>
      </div>
      <dl className="edge-light rounded-2xl plate px-5">
        {providers?.map((p) => (
          <Row key={p.id} label={p.name}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <label className="flex items-center gap-2">
                <Checkbox checked={p.enabled} onCheckedChange={(v) => toggle(p, !!v)} aria-label={`Search ${p.name}`} />{" "}
                Search {p.host}
              </label>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => refresh(p)}
                disabled={!p.enabled || busy === p.id}
                aria-label={`Refresh the ${p.name} catalog`}
              >
                {busy === p.id ? <Working /> : <RefreshCw aria-hidden />} Refresh catalog
              </Button>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {p.syncedAt
                ? `${p.items} components, catalog from ${new Date(p.syncedAt).toLocaleString()}.`
                : "Not downloaded yet; it is fetched the first time you search."}{" "}
              Licence:{" "}
              <a href={p.licence.url} target="_blank" rel="noreferrer" className="text-link">
                {p.licence.name}
              </a>
              {p.licenceMode === "metadataAndLink" && " (titles, descriptions and links only; no code)"}.
            </p>
            {p.storageError && (
              <p role="status" className="mt-1.5 flex items-start gap-1.5 text-xs text-ink-muted">
                <TriangleAlert className="mt-0.5 size-3 shrink-0 text-warning" aria-hidden />
                {p.storageError}
              </p>
            )}
          </Row>
        ))}
      </dl>
    </section>
  );
}

function ExtensionSection({ serverUrl }: { serverUrl?: string }) {
  const { data: settings } = useSettings();
  const commands = settings?.commands;
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["api-token"], queryFn: () => api<{ token: string }>("/api/settings/token") });
  const [shown, setShown] = useState(false);
  const token = data?.token ?? "";
  return (
    <section id="extension" className="scroll-mt-28 space-y-3">
      <div>
        <h2 className="text-[18px] leading-7 font-medium tracking-[-0.01em]">Browser extension</h2>
        <p className="text-sm text-muted-foreground">
          Save the current tab, images and selected text from Chrome. The extension needs this server address and token.
        </p>
      </div>
      <dl className="edge-light rounded-2xl plate px-5">
        <Row label="Server URL" value={serverUrl} />
        <Row label="API token">
          <div className="flex items-center gap-1">
            <code className="min-w-0 flex-1 truncate font-mono text-xs">{shown ? token : "•".repeat(32)}</code>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={shown ? "Hide token" : "Show token"}
              onClick={() => setShown((v) => !v)}
            >
              {shown ? <EyeOff /> : <Eye />}
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Copy token"
              onClick={() => copyText(token, "Token copied")}
            >
              <Copy />
            </Button>
            <ConfirmButton
              title="Generate a new token?"
              description="The extension stops working until you paste the new token into its options."
              confirmLabel="Regenerate"
              onConfirm={async () => {
                await api("/api/settings/token", { method: "POST" });
                qc.invalidateQueries({ queryKey: ["api-token"] });
                toast.success("New token generated");
              }}
            >
              <Button variant="ghost" size="icon-xs" aria-label="Regenerate token">
                <RefreshCw />
              </Button>
            </ConfirmButton>
          </div>
        </Row>
        <Row label="Install" mono={false}>
          <ol className="list-decimal space-y-1 pl-4 text-xs text-muted-foreground">
            <li>
              Run <code className="font-mono [overflow-wrap:anywhere]">{commands?.extension}</code>
              {commands?.packaged ? " in a terminal." : " in the repo."}
            </li>
            <li>
              Open <code className="font-mono">chrome://extensions</code>, enable Developer mode, click “Load unpacked”
              and pick{" "}
              <code className="font-mono [overflow-wrap:anywhere]">
                {commands?.packaged ? `${settings?.dataDir}/extension` : "apps/extension/dist"}
              </code>
              .
            </li>
            <li>Open the extension’s options and paste the server URL and token.</li>
          </ol>
        </Row>
      </dl>
    </section>
  );
}

const SECTIONS = [
  ["storage", "Storage"],
  ["library", "Library"],
  ["public-library", "Public library"],
  ["capture", "Capture"],
  ["search", "Search"],
  ["extension", "Browser extension"],
  ["backup", "Backup & restore"],
  ["tags", "Tags & facets"],
  ["shortcuts", "Shortcuts"],
] as const;

/** The page's sections, beside them on a wide screen and in a row above them otherwise; the one in view is marked. */
function Contents() {
  const [current, setCurrent] = useState<string>("storage");
  useEffect(() => {
    // the section in view is the last one whose top has passed under the header; at the end of the page, the last
    const read = () => {
      const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const passed = SECTIONS.filter(([id]) => (document.getElementById(id)?.getBoundingClientRect().top ?? 1e9) < 160);
      setCurrent((end && window.scrollY > 0 ? SECTIONS.at(-1)! : (passed.at(-1) ?? SECTIONS[0]))[0]);
    };
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, []);
  return (
    <nav
      aria-label="Settings sections"
      className="flex [scrollbar-width:none] gap-0.5 self-start max-lg:-mx-4 max-lg:overflow-x-auto max-lg:px-4 lg:sticky lg:top-[calc(var(--topbar-h)+16px)] lg:flex-col"
    >
      {SECTIONS.map(([id, label]) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={current === id ? "true" : undefined}
          className="flex h-11 shrink-0 items-center rounded-md px-3 text-[14px] whitespace-nowrap text-ink-secondary transition-colors duration-(--t-fast) outline-none hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid aria-[current]:bg-selected aria-[current]:text-ink lg:h-9"
        >
          {label}
        </a>
      ))}
    </nav>
  );
}

export default function SettingsPage() {
  const { data: s } = useSettings();
  const { data: tags = [] } = useTags();
  const showOther = useShowOther();
  return (
    <div className="mx-auto max-w-[976px] px-4 pt-3 pb-20 md:px-5">
      <h1 className="text-[24px] leading-8 font-medium tracking-[-0.02em]">Settings</h1>
      <div className="mt-6 grid grid-cols-1 gap-x-14 gap-y-6 lg:grid-cols-[200px_minmax(0,1fr)]">
        <Contents />
        <div className="min-w-0 space-y-12">
          <section id="storage" className="scroll-mt-28 space-y-3">
            <h2 className="text-[18px] leading-7 font-medium tracking-[-0.01em]">Storage</h2>
            <p className="text-sm text-muted-foreground">
              Configure these with environment variables in{" "}
              <code className="font-mono text-xs [overflow-wrap:anywhere]">
                {s?.commands.packaged ? `${s.dataDir}/.env` : ".env"}
              </code>
              {s?.commands.packaged ? "" : " at the repo root"}, then restart with{" "}
              <code className="font-mono text-xs [overflow-wrap:anywhere]">{s?.commands.start ?? "npm start"}</code>.
            </p>
            <dl className="edge-light rounded-2xl plate px-5">
              <Row label="Data folder" value={s?.dataDir} />
              <Row label="Database">
                {s && (
                  <div className="space-y-0.5">
                    <div>{s.dbMode === "neon" ? "Neon (cloud Postgres)" : "Local Postgres (PGlite, offline)"}</div>
                    <div className="font-mono text-xs break-all text-muted-foreground">{s.dbTarget}</div>
                  </div>
                )}
              </Row>
              <StorageRow />
              {/* reads ~/.claude/skills: part of Skills, outside design */}
              {showOther && <Row label="Global skills" value={s?.skillsDir} />}
              <Row label="Default export folder" value={s?.exportsDir} />
              <Row label="Screenshots">
                {s &&
                  (s.playwright.installed ? (
                    <span className="flex items-center gap-1.5">
                      <Check className="size-3.5 text-success" aria-hidden /> Chromium ready
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <TriangleAlert className="size-3.5 text-warning" aria-hidden /> Chromium is not installed.{" "}
                      {s.commands.packaged ? "Restart PIVOT with" : "Run"}{" "}
                      <code className="font-mono text-xs">{s.commands.browser}</code>
                    </span>
                  ))}
              </Row>
            </dl>
          </section>

          <LibrarySection />
          <PublicLibrarySection />
          <CaptureSection />
          <SearchSection />

          <ExtensionSection serverUrl={s?.serverUrl} />

          <BackupSection />

          <section id="tags" className="scroll-mt-28 space-y-3">
            <div>
              <h2 className="text-[18px] leading-7 font-medium tracking-[-0.01em]">Tags & facets</h2>
              <p className="text-sm text-muted-foreground">Renaming to an existing name merges the two.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {TAG_KINDS.map((kind) => {
                const list = tags.filter((t) => t.kind === kind);
                return (
                  <div key={kind} className="edge-light rounded-2xl plate p-2">
                    <h3 className="px-2 pt-1 pb-2 text-xs font-medium text-muted-foreground">
                      {TAG_KIND_LABELS[kind]} <span className="font-mono">{list.length}</span>
                    </h3>
                    {list.length ? (
                      <ul className="max-h-64 overflow-y-auto">
                        {list.map((t) => (
                          <TagRow key={t.id} tag={t} siblings={list} />
                        ))}
                      </ul>
                    ) : (
                      <p className="px-2 pb-2 text-xs text-muted-foreground">None yet.</p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section id="shortcuts" className="scroll-mt-28 space-y-2 text-sm text-muted-foreground">
            <h2 className="text-[18px] leading-7 font-medium tracking-[-0.01em] text-ink">Shortcuts</h2>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
              <li>
                <kbd className="font-mono">⌘K</kbd> search & commands
              </li>
              <li>
                <kbd className="font-mono">/</kbd> focus library search
              </li>
              <li>
                <kbd className="font-mono">⌘V</kbd> paste URL or image anywhere
              </li>
              <li>
                <kbd className="font-mono">⌘S</kbd> save now
              </li>
              <li>
                <kbd className="font-mono">⇧ click</kbd> select a range
              </li>
              <li>
                <kbd className="font-mono">⌘A</kbd> select all · <kbd className="font-mono">esc</kbd> clear
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
