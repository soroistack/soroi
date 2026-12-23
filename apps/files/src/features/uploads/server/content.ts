import type { ByteRange } from "~/features/storage/server/blob-store";
import { eq } from "drizzle-orm";
import { isTextLike, previewKind } from "~/features/nodes/file-types";
import { requireAccess } from "~/features/nodes/server/access";
import { node } from "~/features/nodes/server/schema";
import { blobStore } from "~/features/storage/server/blob-store";
import {
  errorResponse,
  requestActor,
} from "~/features/uploads/server/request-actor";
import { db } from "~/platform/db";

/** The one range of a `Range: bytes=a-b` header, or null for the whole file. */
export function parseRange(header: string | null, size: number) {
  const match = header ? /^bytes=(\d*)-(\d*)$/.exec(header.trim()) : null;
  if (!match || size === 0) return null;
  const [, from, to] = match;
  if (from === "" && to === "") return null;
  let start: number;
  let end: number;
  if (from === "") {
    start = Math.max(0, size - Number(to));
    end = size - 1;
  } else {
    start = Number(from);
    end = to === "" ? size - 1 : Math.min(Number(to), size - 1);
  }
  if (start > end || start >= size) return "unsatisfiable" as const;
  return { start, end } satisfies ByteRange;
}

// "attachment; filename=…" with a plain fallback and the UTF-8 name.
export function disposition(kind: "inline" | "attachment", name: string) {
  const plain = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return `${kind}; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/**
 * GET /api/content/:id. Images, PDFs, video, audio and text show inline. Text types are sent as
 * text/plain, so HTML or SVG never runs on this origin. Everything else downloads.
 */
export async function serveContent(request: Request, id: string) {
  const headers = new Headers();
  try {
    const actor = await requestActor(request, headers);
    if (!actor) return new Response("Not found", { status: 404, headers });
    const access = await requireAccess(db, actor, id, "view");
    if (access.chain[0]!.kind !== "file")
      return new Response("Not found", { status: 404, headers });
    const [file] = await db
      .select({
        name: node.name,
        mime: node.mime,
        size: node.size,
        blobKey: node.blobKey,
      })
      .from(node)
      .where(eq(node.id, id));
    if (!file?.blobKey)
      return new Response("Not found", { status: 404, headers });

    const download = new URL(request.url).searchParams.has("download");
    const kind = previewKind(file.mime);
    const inline = !download && kind !== "none";
    headers.set(
      "content-type",
      isTextLike(file.mime)
        ? "text/plain; charset=utf-8"
        : inline
          ? file.mime
          : "application/octet-stream",
    );
    headers.set(
      "content-disposition",
      disposition(inline ? "inline" : "attachment", file.name),
    );
    headers.set("accept-ranges", "bytes");
    headers.set("cache-control", "private, no-cache");
    headers.set("x-content-type-options", "nosniff");
    // A PDF opens in the browser's viewer, which a sandbox would block.
    if (kind !== "pdf")
      headers.set(
        "content-security-policy",
        "sandbox; default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'",
      );

    const range = parseRange(request.headers.get("range"), file.size);
    if (range === "unsatisfiable") {
      headers.set("content-range", `bytes */${file.size}`);
      return new Response(null, { status: 416, headers });
    }
    const body = await blobStore().get(file.blobKey, range ?? undefined);
    if (range) {
      headers.set(
        "content-range",
        `bytes ${range.start}-${range.end}/${file.size}`,
      );
      headers.set("content-length", String(range.end - range.start + 1));
      return new Response(body, { status: 206, headers });
    }
    headers.set("content-length", String(file.size));
    return new Response(body, { headers });
  } catch (error) {
    const response = errorResponse(error, headers);
    // Hide whether a file exists from people who cannot see it.
    return response.status === 403
      ? new Response("Not found", { status: 404, headers })
      : response;
  }
}
