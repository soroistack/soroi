import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import type { MediaVariant } from "~/features/media/media-item";
import { and, eq } from "drizzle-orm";
import { sharedAlbumHas } from "~/features/albums/server/service";
import { parseRange } from "~/features/media/server/range";
import { media } from "~/features/media/server/schema";
import { visibleMedia } from "~/features/media/server/service";
import {
  originalPath,
  previewPath,
  thumbPath,
} from "~/features/media/server/storage";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

const UUID = /^[0-9a-f-]{36}$/;
const VARIANTS = new Set<MediaVariant>([
  "thumb",
  "preview",
  "original",
  "download",
]);

// This runs outside a TanStack request, so the session comes from the request itself.
// `headers` gets a renewed session cookie, which the response must carry.
async function canSee(
  request: Request,
  id: string,
  workspaceId: string,
  headers: Headers,
) {
  const api = auth.withRequest(request);
  const user = await api.user();
  for (const cookie of api.headers.getSetCookie())
    headers.append("set-cookie", cookie);
  if (!user) return false;
  const workspaces = await api.workspaces.list();
  if (!workspaces.some((row) => row.workspace.id === workspaceId)) return false;
  const [row] = await db
    .select({ id: media.id })
    .from(media)
    .where(
      and(eq(media.id, id), visibleMedia({ userId: user.id, workspaceId })),
    );
  return row !== undefined;
}

function asciiName(name: string) {
  return name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
}

export async function serveMedia(
  request: Request,
  id: string,
  variant: string,
) {
  const notFound = (headers?: Headers) =>
    new Response("Not found", { status: 404, headers });
  if (!UUID.test(id) || !VARIANTS.has(variant as MediaVariant))
    return notFound();
  const [found] = await db.select().from(media).where(eq(media.id, id));
  if (!found) return notFound();

  const token = new URL(request.url).searchParams.get("s");
  const headers = new Headers();
  const allowed = token
    ? found.deletedAt === null && (await sharedAlbumHas(db, token, id))
    : await canSee(request, id, found.workspaceId, headers);
  if (!allowed) return notFound(headers);

  const copy =
    variant === "thumb"
      ? thumbPath(id)
      : variant === "preview"
        ? previewPath(id)
        : originalPath(id);
  const info = await stat(copy).catch(() => null);
  if (!info) return notFound(headers);

  const original = variant === "original" || variant === "download";
  headers.set("content-type", original ? found.mime : "image/webp");
  // A file never changes after upload. A public link may stop working, so shared copies are not cached for long.
  headers.set(
    "cache-control",
    token ? "public, max-age=3600" : "private, max-age=31536000, immutable",
  );
  headers.set("x-content-type-options", "nosniff");
  headers.set("accept-ranges", "bytes");
  if (variant === "download") {
    headers.set(
      "content-disposition",
      `attachment; filename="${asciiName(found.fileName)}"; filename*=UTF-8''${encodeURIComponent(found.fileName)}`,
    );
  }

  const range = original
    ? parseRange(request.headers.get("range"), info.size)
    : null;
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
    const stream = createReadStream(copy, {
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
    Readable.toWeb(createReadStream(copy)) as ReadableStream,
    { headers },
  );
}
