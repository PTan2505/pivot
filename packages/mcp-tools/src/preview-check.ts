// What PIVOT's check of a component's preview tells the agent (docs/preview-fidelity-plan.md, Phase 2): the verdict and
// its reasons in get_saved_component and save_component, and the two pictures in get_reference_images (which
// "preview"), so the agent compares them before the first edit and tells the user what differs. A warning, never a stop
// (the owner's decision, 2026-12-09).
import type { ComponentMeta, FidelityReport, ResourceDetailDTO } from "@pivot/core/types";
import { imageTokens, type ImagePart } from "./images";
import { ToolError, type PivotSource } from "./source";
import type { ToolResult } from "./tools";

const text = (t: string) => ({ type: "text" as const, text: t });
const image = (p: ImagePart) => ({ type: "image" as const, data: p.data.toString("base64"), mimeType: p.mimeType });

const lookLine = (id: string) =>
  `get_reference_images with id ${id} and which "preview" shows both pictures (21st's, then PIVOT's).`;

/**
 * The check of a component's current preview, in a few lines for the agent; none when there is nothing to say. With
 * `shown`, the two pictures are already in the same answer, so the lines don't point to them.
 */
export function previewCheckLines(c: ComponentMeta, id: string, opts: { shown?: boolean } = {}): string[] {
  const p = c.preview;
  if (p?.status === "building")
    return [
      "Preview check: PIVOT is building the preview and will check it against 21st's picture. Call get_saved_component again before the first edit to the project to read it.",
    ];
  const f = p?.fidelity;
  if (!f) return [];
  const stale = p?.builtFrom && p.builtFrom !== c.codeSha256 ? " (of the preview built from older code)" : "";
  const score =
    f.score !== undefined ? ` Similarity to 21st's picture: ${f.score} (it explains, it never decides).` : "";
  const hasImages = !!(f.images?.pivot || f.images?.reference);
  const pointer = hasImages && !opts.shown ? ` ${lookLine(id)}` : "";
  if (f.verdict === "clean")
    return [`Preview check${stale}: clean. PIVOT's preview shows no sign of differing from 21st's.${score}${pointer}`];
  if (f.verdict === "unknown")
    return [`Preview check${stale}: unknown. ${f.note ?? "PIVOT couldn't open the page to check it."}${pointer}`];
  const look = opts.shown
    ? "compare the two pictures."
    : hasImages
      ? lookLine(id)
      : "look at PIVOT's preview and 21st's picture.";
  return [
    `Preview check${stale}: PIVOT's preview may look different from 21st's.${score}`,
    ...f.reasons.map((r) => `- ${r}`),
    `Before the first edit to the project, ${look} Tell the user what differs and which of the reasons above explains it, then go on (a warning, not a stop). Report a difference nothing explains; never hide one.`,
  ];
}

/** The check in structuredContent: the report without its timestamps' noise. */
export function previewCheckData(c: ComponentMeta): (FidelityReport & { stale: boolean }) | null {
  const f = c.preview?.fidelity;
  return f ? { ...f, stale: !!c.preview?.builtFrom && c.preview.builtFrom !== c.codeSha256 } : null;
}

/** `get_reference_images` with which "preview": 21st's picture, then PIVOT's screenshot as checked. */
export async function previewCheckImages(source: PivotSource, r: ResourceDetailDTO): Promise<ToolResult> {
  const c = r.type === "component" ? (r.meta.component as ComponentMeta | undefined) : undefined;
  if (!c) throw new ToolError("no_images", `${r.title} isn't a saved component; which "preview" is for components.`);
  const f = c.preview?.fidelity;
  const live = new Set(r.assets.filter((a) => !a.missing).map((a) => a.id));
  const pics = [
    f?.images?.reference && live.has(f.images.reference)
      ? { assetId: f.images.reference, label: "21st's preview picture (as 21st took it: its theme, frame and timing)" }
      : null,
    f?.images?.pivot && live.has(f.images.pivot)
      ? {
          assetId: f.images.pivot,
          label: `PIVOT's preview as checked (light theme, offline${f.reference ? `, at 21st's picture size ${f.reference.width}×${f.reference.height}` : ""})`,
        }
      : null,
  ].filter((x): x is { assetId: string; label: string } => !!x);
  if (!pics.length)
    throw new ToolError(
      "no_images",
      c.preview?.status === "building"
        ? `PIVOT is still building ${r.title}'s preview; its check comes with it. Try again shortly.`
        : `${r.title} has no preview check pictures: its preview was built before PIVOT checked previews, or the check couldn't take them. Rebuilding the preview on its page in PIVOT checks it.`,
    );
  const parts: ToolResult["content"] = [];
  const notes: string[] = [];
  for (const pic of pics) {
    const img = await source.agentImage(pic.assetId);
    parts.push(image(img));
    notes.push(`${pic.label}, sent at ${img.width}×${img.height} (~${imageTokens(img.width, img.height)} tokens).`);
  }
  const lines = [r.title, ...notes, ...previewCheckLines(c, r.id, { shown: true })];
  if (f?.verdict === "check")
    lines.push(
      "Compare layout, spacing, colours, type and what is missing. 21st's picture may be mid-animation, inside its frame, or in another theme: that alone isn't a difference in the build.",
    );
  return {
    content: [text(lines.join("\n")), ...parts],
    structuredContent: {
      which: "preview",
      verdict: f?.verdict ?? null,
      reasons: f?.reasons ?? [],
      score: f?.score ?? null,
      images: pics,
    },
  };
}
