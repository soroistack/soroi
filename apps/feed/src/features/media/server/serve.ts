import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { and, eq, or } from "drizzle-orm";
import { parseRange } from "~/features/media/server/range";
import { media } from "~/features/media/server/schema";
import {
  displayPath,
  linkImagePath,
  originalPath,
  posterPath,
} from "~/features/media/server/storage";
import { canSeePost } from "~/features/posts/server/access";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

const UUID = /^[0-9a-f-]{36}$/;
const VARIANTS = new Set(["display", "original", "poster", "link"]);

// This runs outside a TanStack request, so the session comes from the request itself.
// `headers` gets a renewed session cookie, which the response must carry.
async function viewerOf(request: Request, headers: Headers) {
  const api = auth.withRequest(request);
  const user = await api.user();
  for (const cookie of api.headers.getSetCookie())
    headers.append("set-cookie", cookie);
  return user ? { userId: user.id } : null;
}

async function sendFile(
  request: Request,
  path: string,
  type: string,
  headers: Headers,
) {
  const info = await stat(path).catch(() => null);
  if (!info) return new Response("Not found", { status: 404, headers });
  headers.set("content-type", type);
  // A file never changes after upload. Only signed-in members get it, so browsers keep it private.
  headers.set("cache-control", "private, max-age=31536000, immutable");
  headers.set("x-content-type-options", "nosniff");
  headers.set("accept-ranges", "bytes");
  const range = parseRange(request.headers.get("range"), info.size);
  if (range === "invalid") {
    headers.set("content-range", `bytes */${info.size}`);
    return new Response(null, { status: 416, headers });
  }
  if (range) {
    headers.set(
      "content-range",
      `bytes ${range.start}-${range.end}/${info.size}`,
    );
    headers.set("content-length", String(range.end - range.start + 1));
    const stream = createReadStream(path, {
      start: range.start,
      end: range.end,
    });
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers,
    });
  }
  headers.set("content-length", String(info.size));
  return new Response(
    Readable.toWeb(createReadStream(path)) as ReadableStream,
    {
      headers,
    },
  );
}

// /media/<media id>/display|original|poster for uploads, /media/<link id>/link for link pictures.
export async function serveMedia(
  request: Request,
  id: string,
  variant: string,
) {
  const headers = new Headers();
  const notFound = () => new Response("Not found", { status: 404, headers });
  if (!UUID.test(id) || !VARIANTS.has(variant)) return notFound();
  const viewer = await viewerOf(request, headers);
  if (!viewer) return notFound();
  // Link pictures are copies of public pages. Any signed-in person may load one, so the composer can show it.
  if (variant === "link")
    return sendFile(request, linkImagePath(id), "image/webp", headers);

  const [found] = await db
    .select({ id: media.id, mime: media.mime, kind: media.kind })
    .from(media)
    .where(
      and(
        eq(media.id, id),
        or(eq(media.ownerId, viewer.userId), canSeePost(media.postId, viewer)),
      ),
    );
  if (!found) return notFound();
  if (variant === "original")
    return sendFile(request, originalPath(id), found.mime, headers);
  if (variant === "poster" && found.kind === "video")
    return sendFile(request, posterPath(id), "image/webp", headers);
  if (variant === "display" && found.kind === "image")
    return sendFile(request, displayPath(id), "image/webp", headers);
  return notFound();
}
