"use client";

import { Camera, Check, Copy } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { pageStyleLines, pageStyleOf } from "@pivot/core/page-style";
import type { PageStyle, PageStyleFont, ResourceDTO } from "@pivot/core/types";
import { Button } from "@/components/ui/button";
import { api, useInvalidate } from "@/lib/api";

/**
 * A captured reference's Style sheet (docs/design-quality-plan.md, Phase 5), under the screenshots: what the page
 * really uses, as Phase 3 read it at capture (fonts, type scale, colours, radii, surfaces, section padding), with Copy
 * style for a chat. A specimen uses a font only when this computer has it: PIVOT never loads the site's fonts.
 */

const ROLES: { key: keyof PageStyle["fonts"]; label: string }[] = [
  { key: "heading", label: "Headings" },
  { key: "body", label: "Body" },
  { key: "ui", label: "Buttons" },
];

/** Whether a family renders here: its text measures differently from each fallback's. Font names are never loaded. */
function installed(family: string) {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return false;
  const text = "mmmmmmmmmmlli1WQ@";
  return ["monospace", "serif", "sans-serif"].some((fallback) => {
    ctx.font = `72px ${fallback}`;
    const base = ctx.measureText(text).width;
    ctx.font = `72px "${family.replace(/"/g, "")}", ${fallback}`;
    return ctx.measureText(text).width !== base;
  });
}

const seen = new Map<string, boolean>();
const isInstalled = (f: string) => {
  if (!seen.has(f)) seen.set(f, installed(f));
  return seen.get(f)!;
};

/** The families that render here, measured once in the browser (none while rendering on the server). */
function useInstalled(families: string[]) {
  const here = useSyncExternalStore(
    () => () => {},
    () => families.filter(isInstalled).join("|"),
    () => "",
  );
  return new Set(here.split("|").filter(Boolean));
}

const metrics = (f: PageStyleFont) =>
  `${f.size}${f.lineHeight ? `/${f.lineHeight}` : ""} · ${f.weight}${f.webFont ? "" : " · system font"}`;

/** "Read Dec 13" in the owner's own locale. */
const readOn = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

function Swatch({ hex, role }: { hex: string; role: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {/* a hairline ring: a swatch close to the card's colour still shows its edge */}
      <span
        aria-hidden
        className="h-11 rounded-[10px] shadow-[inset_0_0_0_1px_rgb(255_238_222/0.28)]"
        style={{ background: hex }}
      />
      <span className="font-mono text-[12px] text-ink">{hex}</span>
      <span className="text-[12px] text-ink-subtle">{role}</span>
    </div>
  );
}

function Radius({ value }: { value: string }) {
  const pill = value === "pill";
  return (
    <div className="flex flex-col items-center gap-1">
      <span
        aria-hidden
        className="h-7 border-[1.5px] border-ink-secondary"
        style={
          pill
            ? { width: 44, borderRadius: 999 }
            : {
                width: 28,
                borderRadius: `${value} 0 0 0`,
                borderRightColor: "transparent",
                borderBottomColor: "transparent",
              }
        }
      />
      <span className="font-mono text-[12px] text-ink-muted">{value}</span>
    </div>
  );
}

function CopyStyle({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      // another click restarts the 1.5s
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn’t copy: the browser refused the clipboard.");
    }
  };
  return (
    <>
      <Button size="sm" variant="secondary" className="bg-surface-raised max-sm:h-11" onClick={copy}>
        {/* M4: the two icons share one cell, so the button keeps its width */}
        <span aria-hidden className="grid [&>*]:col-start-1 [&>*]:row-start-1">
          <Copy
            className="transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-[on=false]:scale-90 data-[on=false]:opacity-0 motion-reduce:scale-100"
            data-on={!copied}
          />
          <Check
            className="transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-[on=false]:scale-90 data-[on=false]:opacity-0 motion-reduce:scale-100"
            data-on={copied}
          />
        </span>
        Copy style
      </Button>
      <span role="status" className="sr-only">
        {copied ? "Style copied" : ""}
      </span>
    </>
  );
}

/** The text Copy style puts on the clipboard: the page, then one line per part (as get_reference gives an agent). */
export function styleText(style: PageStyle, title: string, url: string | null) {
  return [`Style of ${title}${url ? ` (${url})` : ""}:`, ...pageStyleLines(style).map((l) => `- ${l}`)].join("\n");
}

export function ReferenceStyle({ resource }: { resource: ResourceDTO }) {
  const style = pageStyleOf(resource.meta);
  const families = style ? [...new Set(ROLES.flatMap((r) => style.fonts[r.key]?.family ?? []))] : [];
  const here = useInstalled(families);
  const invalidate = useInvalidate();
  const captured = resource.captureStatus === "done" || resource.captureStatus === "partial";
  const capturing = resource.captureStatus === "pending";

  if (!style) {
    // a reference captured before PIVOT read styles: say how to get it, in the same place
    if (resource.type !== "reference" || !resource.sourceUrl || !captured) return null;
    return (
      <section aria-labelledby="style-heading" className="rounded-[14px] bg-surface p-4 sm:p-[18px]">
        <h2 id="style-heading" className="text-[16px] font-medium text-ink">
          Style <span className="text-[13px] font-normal text-ink-subtle">· not read yet</span>
        </h2>
        <p className="mt-1 text-[14px] text-ink-secondary">Retake the screenshot to read its style.</p>
        <Button
          size="sm"
          variant="secondary"
          className="mt-3 bg-surface-raised max-sm:h-11"
          disabled={capturing}
          onClick={async () => {
            try {
              await api(`/api/resources/${resource.id}/capture`, { method: "POST", json: {} });
              invalidate(resource.id);
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Could not start capture");
            }
          }}
        >
          <Camera /> {capturing ? "Capturing…" : "Retake screenshot"}
        </Button>
      </section>
    );
  }

  const missing = families.filter((f) => !here.has(f));
  const colours: { hex: string; role: string }[] = [
    { hex: style.colors.background, role: "background" },
    ...(style.colors.text ? [{ hex: style.colors.text, role: "text" }] : []),
    ...style.colors.accents.map((hex) => ({ hex, role: "accent" })),
  ];
  const surfaces =
    style.surfaces === "flat"
      ? "Flat (no shadow or border)"
      : `${style.surfaces[0].toUpperCase()}${style.surfaces.slice(1)}`;

  return (
    <section aria-labelledby="style-heading" className="rounded-[14px] bg-surface p-4 sm:p-[18px]">
      <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1">
        <h2 id="style-heading" className="text-[16px] font-medium text-ink">
          Style
        </h2>
        <p className="text-[12px] text-ink-subtle max-sm:order-last max-sm:w-full">
          What the page really uses
          {style.colorScheme ? ` · ${style.colorScheme} scheme` : ""} · read {readOn(style.readAt)} from the desktop
          capture
        </p>
        <span className="ml-auto">
          <CopyStyle text={styleText(style, resource.title, resource.sourceUrl)} />
        </span>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {ROLES.map(({ key, label }) => {
          const f = style.fonts[key];
          if (!f) return null;
          return (
            <div key={key} className="min-w-0 rounded-[10px] bg-surface-raised p-3.5">
              <div className="text-[12px] text-ink-subtle">{label}</div>
              <div
                aria-hidden
                className="my-2 truncate leading-[1.05] tracking-[-0.02em] text-ink"
                style={{
                  fontFamily: here.has(f.family) ? `"${f.family}", var(--font-sans)` : "var(--font-sans)",
                  fontSize: Math.min(f.size, 44),
                  fontWeight: f.weight,
                }}
              >
                Aa Bb
              </div>
              <div className="truncate font-mono text-[13px] text-ink">{f.family}</div>
              <div className="font-mono text-[12px] text-ink-muted">{metrics(f)}</div>
            </div>
          );
        })}
      </div>
      {missing.length > 0 && (
        <p className="mt-1.5 text-[12px] text-ink-subtle">
          {missing.join(", ")} {missing.length === 1 ? "isn’t" : "aren’t"} installed here: specimens use Geist.
        </p>
      )}

      <div className="mt-4 grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <div className="min-w-0">
          <h3 className="mb-1.5 text-[12px] text-ink-muted">Colours</h3>
          <div className="grid grid-cols-3 gap-x-2 gap-y-3.5 sm:grid-cols-6">
            {colours.map((c, i) => (
              <Swatch key={`${c.hex}-${i}`} {...c} />
            ))}
          </div>
          {style.radii.length > 0 && (
            <>
              <h3 className="mt-4 mb-1.5 text-[12px] text-ink-muted">Radii</h3>
              <div className="flex flex-wrap gap-3.5">
                {style.radii.map((r) => (
                  <Radius key={r} value={r} />
                ))}
              </div>
            </>
          )}
          <dl className="mt-4 grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px]">
            <dt className="text-ink-subtle">Surfaces</dt>
            <dd className="text-ink">{surfaces}</dd>
            {style.sectionPadding.length > 0 && (
              <>
                <dt className="text-ink-subtle">Section padding</dt>
                <dd className="font-mono text-ink">{style.sectionPadding.map((v) => `${v}px`).join(", ")}</dd>
              </>
            )}
          </dl>
        </div>
        {style.typeScale.length > 0 && (
          <div className="min-w-0">
            <h3 className="mb-1 text-[12px] text-ink-muted">Type scale</h3>
            <ol aria-label="Type scale, largest first">
              {style.typeScale.map((px) => (
                <li key={px} className="flex items-baseline gap-2.5 py-0.5 leading-[1.1]">
                  <span className="w-7 text-right font-mono text-[12px] text-ink-subtle">
                    {px}
                    <span className="sr-only">px</span>
                  </span>
                  {/* drawn at most 40px; the real size is the number beside it */}
                  <span
                    aria-hidden
                    className="font-medium tracking-[-0.01em] text-ink"
                    style={{ fontSize: Math.min(px, 40) }}
                  >
                    Ag
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}
