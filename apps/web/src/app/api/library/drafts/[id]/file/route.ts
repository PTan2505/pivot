import { draftPart } from "@pivot/core/library-drafts";
import { PREVIEW_POLICY } from "@pivot/core/library-frame";
import { HttpError, route, type IdParams } from "@/lib/server/http";

/**
 * One of a draft's own files: `?name=files.zip`, `preview.html` or a picture. The preview is code, so it answers with
 * the closed frame's policy and a sandbox: opened by its own link, it still can't reach PIVOT.
 */
export const GET = route(async (req: Request, { params }: IdParams) => {
  const part = await draftPart((await params).id, new URL(req.url).searchParams.get("name") ?? "");
  if (!part) throw new HttpError(404, "The draft has no such file.");
  const shown = part.type.startsWith("image/") || part.type.startsWith("text/html");
  return new Response(new Uint8Array(part.data), {
    headers: {
      "Content-Type": part.type,
      "Content-Length": String(part.data.byteLength),
      "Content-Disposition": `${shown ? "inline" : "attachment"}; filename="${part.file}"`,
      "Content-Security-Policy": `${PREVIEW_POLICY}; frame-ancestors 'self'; sandbox allow-scripts`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
});
