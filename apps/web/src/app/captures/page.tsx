"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import type { CaptureAttemptDTO } from "@pivot/core/types";
import { Working } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { api, useInvalidate } from "@/lib/api";
import { cn } from "@/lib/utils";

type Attempt = CaptureAttemptDTO & { title: string; type: string };

const STATUS: Record<CaptureAttemptDTO["status"], string> = {
  deferred: "Requested for later",
  queued: "Queued",
  capturing: "Capturing",
  completed: "Completed",
  partial: "Partial",
  failed: "Failed",
  cancelled: "Cancelled",
};

const FILTERS = [
  { id: "all", label: "All", statuses: "" },
  { id: "requested", label: "Requested for later", statuses: "deferred" },
  { id: "active", label: "Queued & capturing", statuses: "queued,capturing" },
  { id: "problems", label: "Failed & partial", statuses: "failed,partial" },
] as const;

/** Every server capture, newest first: what is waiting, what is running, what failed and why. */
export default function CapturesPage() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const statuses = FILTERS.find((f) => f.id === filter)!.statuses;
  const invalidate = useInvalidate();
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["captures", statuses],
    queryFn: () => api<{ attempts: Attempt[] }>(`/api/captures?limit=100${statuses ? `&status=${statuses}` : ""}`),
    // keep it live while something is still running
    refetchInterval: (q) =>
      q.state.data?.attempts.some((a) => a.status === "queued" || a.status === "capturing") ? 2000 : false,
  });

  const act = async (a: Attempt, method: "POST" | "DELETE") => {
    try {
      await api(`/api/resources/${a.resourceId}/capture`, { method });
      toast.success(method === "POST" ? "Capture queued" : "Capture cancelled; saved screenshots are kept");
      invalidate(a.resourceId);
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    }
  };

  const runLater = async (a: Attempt, what: "run" | "drop") => {
    try {
      await api(what === "run" ? `/api/captures/${a.id}/run` : `/api/captures/${a.id}`, {
        method: what === "run" ? "POST" : "DELETE",
      });
      toast.success(what === "run" ? "Capturing now" : "Request dropped");
      invalidate(a.resourceId);
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    }
  };
  const { data: health } = useQuery({
    queryKey: ["capture-health"],
    queryFn: () =>
      api<{
        failingSites: { host: string; failures: number; lastError: string | null }[];
        regressions: { resourceId: string; title: string; reasons: string[] }[];
      }>("/api/captures/health"),
  });

  const attempts = data?.attempts ?? [];
  return (
    <div className="mx-auto max-w-[976px] space-y-6 px-4 pt-3 pb-20 md:px-5">
      <div className="space-y-1">
        <h1 className="text-[24px] leading-8 font-medium tracking-[-0.02em]">Capture queue</h1>
        <p className="max-w-[68ch] text-sm text-ink-muted">
          Screenshots PIVOT takes in the background. They keep going when the extension popup closes; progress is shown
          as a status, not a percentage.
        </p>
      </div>
      {health && (health.failingSites.length > 0 || health.regressions.length > 0) && (
        <section
          role="status"
          aria-label="Worth a look"
          className="edge-light space-y-1.5 rounded-2xl plate p-4 text-sm"
        >
          <h2 className="text-ink">Worth a look</h2>
          {health.failingSites.map((h) => (
            <p key={h.host} className="text-ink-muted">
              <span className="text-warning">{h.host}</span> failed {h.failures} times this week with no success since
              {h.lastError ? `: ${h.lastError}` : "."} Retrying won’t help until that changes; upload a screenshot or
              use the extension.
            </p>
          ))}
          {health.regressions.map((r) => (
            <p key={r.resourceId} className="text-ink-muted">
              <Link href={`/r/${r.resourceId}`} className="text-ink hover:underline">
                {r.title}
              </Link>
              : the newest capture looks worse than an earlier one ({r.reasons.join(", ")}).
            </p>
          ))}
        </section>
      )}
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={0.5}
        value={filter}
        onValueChange={(v) => v && setFilter(v as typeof filter)}
        aria-label="Show"
        className="max-w-full [scrollbar-width:none] overflow-x-auto"
      >
        {FILTERS.map((f) => (
          <ToggleGroupItem key={f.id} value={f.id} className="shrink-0">
            {f.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {isLoading ? (
        <Working className="size-4" label="Loading" />
      ) : attempts.length === 0 ? (
        <div className="edge-light grid min-h-[220px] place-content-center gap-1 rounded-2xl plate p-8 text-center">
          <p className="text-[15px] font-medium text-ink">
            {filter === "all" ? "No captures yet" : "Nothing here right now"}
          </p>
          <p className="text-sm text-ink-muted">Save an address from Add and its screenshots show up here.</p>
        </div>
      ) : (
        <ol className="space-y-2">
          {attempts.map((a) => {
            const ctx = a.context as {
              colorScheme?: string;
              theme?: string;
              retries?: number;
              expandContent?: boolean;
            };
            const running = a.status === "queued" || a.status === "capturing";
            return (
              <li
                key={a.id}
                className="edge-light flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl plate px-4 py-3"
              >
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full bg-surface-raised px-2.5 py-0.5 text-xs",
                    a.status === "failed"
                      ? "text-danger"
                      : a.status === "partial"
                        ? "text-warning"
                        : "text-ink-secondary",
                  )}
                >
                  {running && <Working className="size-3.5" />}
                  {STATUS[a.status]}
                </span>
                <Link href={`/r/${a.resourceId}`} className="min-w-0 flex-1 truncate text-sm hover:underline">
                  {a.title}
                </Link>
                <time className="font-mono text-xs text-ink-subtle tabular-nums" dateTime={a.requestedAt}>
                  {new Date(a.requestedAt).toLocaleString()}
                </time>
                {a.status === "deferred" ? (
                  <span className="flex gap-1.5">
                    <Button size="xs" variant="secondary" onClick={() => runLater(a, "run")}>
                      Capture now
                    </Button>
                    <Button size="xs" variant="ghost" onClick={() => runLater(a, "drop")}>
                      Drop
                    </Button>
                  </span>
                ) : running ? (
                  <Button size="xs" variant="secondary" onClick={() => act(a, "DELETE")}>
                    Cancel
                  </Button>
                ) : (
                  (a.status === "failed" || a.status === "partial" || a.status === "cancelled") && (
                    <Button size="xs" variant="secondary" onClick={() => act(a, "POST")}>
                      Retry
                    </Button>
                  )
                )}
                <p className="basis-full text-xs text-ink-muted">
                  {[
                    ctx.colorScheme ?? ctx.theme,
                    ctx.expandContent ? "expanded content" : null,
                    ctx.retries ? `${ctx.retries} automatic retr${ctx.retries > 1 ? "ies" : "y"}` : null,
                    a.quality === "needs_review" ? `needs review (${a.qualityReasons.join(", ")})` : null,
                    a.error,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
