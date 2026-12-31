"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ComponentProps } from "react";
import type { ComponentMeta, MyDesignMeta, ResourceDetailDTO } from "@pivot/core/types";
import { Working } from "@/components/brand";
import { LiveFrame, ReloadButton } from "@/components/code-stage";
import { CopyMenu, copySourceOf } from "@/components/copy-menu";
import { inFrame } from "@/components/my-design-detail";
import { WIDTHS, WidthSwitch, type Width } from "@/components/preview-widths";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { stepBackTo } from "@/lib/step-back";

/** Goes back to the item's own page, on whichever of its tabs it was left; false when it wasn't opened from there. */
const backToItem = (id: string) => stepBackTo((url) => url.pathname === `/r/${id}`);

/** The way back to the item's page. It replaces this page when there is none to go back to, so no loop is left behind. */
function BackToItem({
  id,
  ...props
}: { id: string } & Omit<ComponentProps<typeof Link>, "href" | "replace" | "onClick">) {
  return (
    <Link
      {...props}
      href={`/r/${id}`}
      replace
      onClick={(e) => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && backToItem(id)) e.preventDefault();
      }}
    />
  );
}

/** A saved design or component full screen and live, at the window's own width or as a tablet or a phone (`?width=`). */
function FullView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const asked = useSearchParams().get("width") ?? "";
  const [width, setWidth] = useState<Width>(asked in WIDTHS ? (asked as Width) : "desktop");
  const [run, setRun] = useState(0);
  const {
    data: r,
    isLoading,
    error,
  } = useQuery({ queryKey: ["resource", id], queryFn: () => api<ResourceDetailDTO>(`/api/resources/${id}`) });
  useEffect(() => {
    if (r) document.title = `${r.title} · Full screen · PIVOT`;
  }, [r]);
  // Esc goes back to its page; a menu that is open takes the key first
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("[role=menu]"))
        if (!backToItem(id)) router.replace(`/r/${id}`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [id, router]);

  if (isLoading)
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-canvas text-ink-muted" role="status">
        <Working className="size-5" label="Loading the preview" />
      </div>
    );
  const design = r?.meta.myDesign as MyDesignMeta | undefined;
  const component = r?.meta.component as ComponentMeta | undefined;
  const sha = (design ?? component)?.preview?.sha256;
  const source = r && copySourceOf(r);
  if (error || !r || !sha || !source)
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-canvas px-4 text-center">
        <div className="space-y-4">
          <p className="text-ink-muted">
            {error ? error.message : !r ? "PIVOT has nothing saved with that id." : "It has no live preview yet."}
          </p>
          <Button variant="secondary" asChild>
            {r ? (
              <BackToItem id={id}>
                <ArrowLeft /> Back to its page
              </BackToItem>
            ) : (
              <Link href="/">
                <ArrowLeft /> Library
              </Link>
            )}
          </Button>
        </div>
      </div>
    );
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-canvas">
      <header className="grid h-14 shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button size="icon" variant="secondary" asChild className="[@media(pointer:coarse)]:size-11">
            <BackToItem id={id} aria-label="Back to its page">
              <ArrowLeft />
            </BackToItem>
          </Button>
          <h1 className="truncate text-sm font-medium text-ink">{r.title}</h1>
        </div>
        <WidthSwitch value={width} onChange={setWidth} className="max-sm:hidden" />
        <div className="flex items-center justify-end gap-2">
          <ReloadButton onClick={() => setRun((n) => n + 1)} />
          <CopyMenu source={source} className="max-sm:hidden" />
        </div>
      </header>
      <LiveFrame
        sha256={sha}
        title={r.title}
        width={width}
        centre={!!component || (!!design && inFrame(design))}
        run={run}
        className="min-h-0 flex-1"
      />
    </div>
  );
}

export default function FullViewPage() {
  return (
    <Suspense>
      <FullView />
    </Suspense>
  );
}
