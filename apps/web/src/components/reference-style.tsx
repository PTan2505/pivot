"use client";

import { Camera, Check, Copy } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { pageStyleLines, pageStyleOf } from "@pivot/core/page-style";
import type { PageStyle, PageStyleFont, ResourceDTO } from "@pivot/core/types";
import { Button } from "@/components/ui/button";
import { api, useInvalidate } from "@/lib/api";
import { copyText } from "@/lib/clipboard";

/**
 * "Style on the page" (docs/design-quality-plan.md, Phase 5), under a captured reference: what the page really uses, as
 * read at capture (colours, fonts, type scale, radii, surfaces, section padding), with Copy style for a chat.
 */

const ROLES: { key: keyof PageStyle["fonts"]; label: string }[] = [
  { key: "heading", label: "Headings" },
  { key: "body", label: "Body" },
  { key: "ui", label: "Buttons" },
];

const metrics = (f: PageStyleFont) =>
  `${f.size}${f.lineHeight ? `/${f.lineHeight}` : ""} · ${f.weight}${f.webFont ? "" : " · system font"}`;

/** "Read Dec 13" in the owner's own locale. */
const readOn = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/** One colour the page uses: pressing it copies the value. */
function Swatch({ hex, role }: { hex: string; role: string }) {
  return (
    <button
      type="button"
      title={`${hex}, ${role}`}
      aria-label={`Copy ${hex}, ${role}`}
      onClick={() => copyText(hex, `Copied ${hex}`)}
      className="h-7 w-11 rounded-md inset-ring inset-ring-edge outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid max-sm:h-11 max-sm:w-14"
      style={{ background: hex }}
    />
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
      <Button size="sm" variant="secondary" className="max-sm:h-11" onClick={copy}>
        {/* M4: the two icons share one cell, so the button keeps its width */}
        <span aria-hidden className="grid [&>*]:col-start-1 [&>*]:row-start-1">
          <Copy
            className="transition-[opacity,scale] duration-(--t-fast) ease-(--ease-arrive) data-[on=false]:scale-90 data-[on=false]:opacity-0 motion-reduce:scale-100"
            data-on={!copied}
          />
          <Check
            className="transition-[opacity,scale] duration-(--t-fast) ease-(--ease-arrive) data-[on=false]:scale-90 data-[on=false]:opacity-0 motion-reduce:scale-100"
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

/** What there is to show: the style read at capture, a way to read it, or nothing. */
export function referenceStyleState(resource: ResourceDTO): "read" | "unread" | null {
  if (pageStyleOf(resource.meta)) return "read";
  const captured = resource.captureStatus === "done" || resource.captureStatus === "partial";
  return resource.type === "reference" && resource.sourceUrl && captured ? "unread" : null;
}

export function ReferenceStyle({ resource }: { resource: ResourceDTO }) {
  const style = pageStyleOf(resource.meta);
  const invalidate = useInvalidate();
  const capturing = resource.captureStatus === "pending";

  if (!style)
    // a reference captured before PIVOT read styles: say how to get it, in the same place
    return (
      <>
        <p className="text-[14px] text-ink-secondary">Not read yet. Retake the screenshot to read its style.</p>
        <Button
          size="sm"
          variant="secondary"
          className="max-sm:h-11"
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
      </>
    );

  const colours: { hex: string; role: string }[] = [
    { hex: style.colors.background, role: "background" },
    ...(style.colors.text ? [{ hex: style.colors.text, role: "text" }] : []),
    ...style.colors.accents.map((hex) => ({ hex, role: "accent" })),
  ];
  const facts: [string, string][] = [
    ...ROLES.flatMap(({ key, label }): [string, string][] => {
      const f = style.fonts[key];
      return f ? [[label, `${f.family} ${metrics(f)}`]] : [];
    }),
    ...(style.typeScale.length ? [["Sizes", style.typeScale.join(", ")] as [string, string]] : []),
    ...(style.radii.length ? [["Radii", style.radii.join(", ")] as [string, string]] : []),
    [
      "Surfaces",
      style.surfaces === "flat"
        ? "Flat, no shadow or border"
        : `${style.surfaces[0].toUpperCase()}${style.surfaces.slice(1)}`,
    ],
    ...(style.sectionPadding.length
      ? [["Padding", style.sectionPadding.map((v) => `${v}px`).join(", ")] as [string, string]]
      : []),
  ];

  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        {colours.map((c, i) => (
          <Swatch key={`${c.hex}-${i}`} {...c} />
        ))}
      </div>
      <dl className="grid grid-cols-[84px_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5 text-[14px]">
        {facts.map(([k, v]) => (
          <Fragment key={k}>
            <dt className="text-ink-muted">{k}</dt>
            <dd className="font-mono text-[13px] break-words text-ink">{v}</dd>
          </Fragment>
        ))}
      </dl>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <CopyStyle text={styleText(style, resource.title, resource.sourceUrl)} />
        <p className="text-[13px] text-ink-muted">
          Read {readOn(style.readAt)}
          {style.colorScheme ? `, ${style.colorScheme} scheme` : ""}
        </p>
      </div>
    </>
  );
}
