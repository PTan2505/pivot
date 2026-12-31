"use client";

// The stage of a design in the public library and of a draft on its way there: the frame, its widths, reload and full
// screen. The picture stands there at once; the design itself, running shut in, takes its place when it is ready.
import { Maximize2, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { usePictureArrival, useWidthTravel } from "@/components/picture-motion";
import { WIDTHS, WidthSwitch, type Width } from "@/components/preview-widths";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { LibraryKind } from "@pivot/core/library-fields";

const HEIGHT: Record<Width, number> = { desktop: 900, tablet: 1112, phone: 844 };
const SHOWN: Record<Width, string> = { desktop: "max-w-full", tablet: "max-w-[560px]", phone: "max-w-[330px]" };

/** A design runs shut in: scripts and nothing else, never with the page's own origin (S4). */
function Running({
  src,
  name,
  onReady,
  className,
  style,
}: {
  src: string;
  name: string;
  onReady?: () => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <iframe
      src={src}
      title={`${name}, running`}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      onLoad={onReady}
      className={cn("block border-0", className)}
      style={style}
    />
  );
}

function useWidthOf(ref: RefObject<HTMLElement | null>) {
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const see = new ResizeObserver(([e]) => setW(e.contentRect.width));
    see.observe(el);
    return () => see.disconnect();
  }, [ref]);
  return w;
}

/** One screen of a design at its real size, made smaller to fit, over its picture until it runs. */
function Screen({ of, width, run }: { of: Stageable; width: Width; run: number }) {
  const box = useRef<HTMLDivElement>(null);
  const w = useWidthOf(box);
  const [pictured, setPictured] = useState(false);
  const [ready, setReady] = useState(false);
  return (
    <div
      ref={box}
      className="relative w-full overflow-hidden bg-canvas"
      style={{ aspectRatio: `${WIDTHS[width]} / ${HEIGHT[width]}` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a stored picture, outside the app's image route */}
      <img
        src={of.shot(width)}
        alt=""
        className="absolute inset-0 size-full object-cover object-top"
        onLoad={() => setPictured(true)}
        onError={() => setPictured(true)}
      />
      {/* the design itself comes after its picture: on a slow phone the two would hold each other up */}
      {of.preview && pictured && w > 0 && (
        <Running
          key={run}
          src={of.preview}
          name={of.name}
          onReady={() => setReady(true)}
          className={cn(
            "absolute top-0 left-0 origin-top-left transition-opacity duration-(--t-slow)",
            !ready && "opacity-0",
          )}
          style={{ width: WIDTHS[width], height: HEIGHT[width], transform: `scale(${w / WIDTHS[width]})` }}
        />
      )}
    </div>
  );
}

export interface Stageable {
  id: string;
  name: string;
  kind: LibraryKind;
  /** The picture taken of it at a width. */
  shot: (width: Width) => string;
  /** Where it runs; null while that is being read. */
  preview: string | null;
}

export function LibraryStage({ of, tabs, children }: { of: Stageable; tabs?: ReactNode; children?: ReactNode }) {
  const project = of.kind === "Project";
  const [width, setWidth] = useState<Width>(() => (project && innerWidth < 640 ? "phone" : "desktop"));
  const [run, setRun] = useState(0);
  const [full, setFull] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const before = useWidthTravel(stage, width);
  usePictureArrival(of.id, stage, true);
  return (
    <>
      <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2">
        {tabs}
        {!children && (
          <div
            className={cn(
              "flex flex-wrap items-center gap-1.5",
              tabs ? "ml-auto" : "w-full justify-end max-sm:justify-between",
            )}
          >
            {project && (
              <WidthSwitch
                value={width}
                onChange={(w) => {
                  before();
                  setWidth(w);
                }}
              />
            )}
            <Button
              size="icon-sm"
              variant="secondary"
              aria-label="Start the preview again"
              className="max-lg:size-11"
              onClick={() => setRun(run + 1)}
            >
              <RotateCcw />
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="max-lg:h-11 max-sm:w-11 max-sm:px-0"
              onClick={() => setFull(true)}
            >
              <Maximize2 />
              <span className="max-sm:sr-only">Full screen</span>
            </Button>
          </div>
        )}
      </div>
      {children ?? (
        <div
          ref={stage}
          className={cn(
            "pic-edge grid place-items-center overflow-hidden rounded-2xl bg-surface",
            width !== "desktop" && "py-6",
          )}
        >
          <div data-picture className={cn("w-full", SHOWN[width], width !== "desktop" && "overflow-hidden rounded-xl")}>
            {project ? (
              <Screen key={width} of={of} width={width} run={run} />
            ) : (
              <div className="relative min-h-[min(560px,60vh)]">
                {/* eslint-disable-next-line @next/next/no-img-element -- a stored picture, not one of the app's */}
                <img src={of.shot("desktop")} alt="" className="absolute inset-0 size-full object-cover object-top" />
                {of.preview && (
                  <Running key={run} src={of.preview} name={of.name} className="absolute inset-0 size-full" />
                )}
              </div>
            )}
          </div>
        </div>
      )}
      <Dialog open={full} onOpenChange={setFull}>
        <DialogContent className="flex h-dvh w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:max-w-none">
          <DialogHeader className="flex h-14 shrink-0 flex-row items-center gap-3 pr-14 pl-5">
            <DialogTitle className="truncate text-[15px]">{of.name}</DialogTitle>
            <DialogDescription className="sr-only">The design, running at full size</DialogDescription>
          </DialogHeader>
          {of.preview && <Running src={of.preview} name={of.name} className="min-h-0 w-full flex-1" />}
        </DialogContent>
      </Dialog>
    </>
  );
}
