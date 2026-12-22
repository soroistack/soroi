import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { eq } from "drizzle-orm";
import { readableChannel } from "~/features/channels/server/service";
import { isImageType } from "~/features/files/file-kind";
import { attachment } from "~/features/files/server/schema";
import { filePath } from "~/features/files/server/storage";
import { isAdminRole } from "~/features/members/roles";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

const notFound = () => new Response("Not found.", { status: 404 });

// Only people who can read the channel get the file. Images show inline; every other file downloads,
// so an uploaded HTML file never runs on this domain.
// This runs outside a TanStack request, so the session comes from the request itself.
export async function serveFile(request: Request, fileId: string) {
  if (!/^[0-9a-f-]{36}$/.test(fileId)) return notFound();
  const api = auth.withRequest(request);
  const user = await api.user();
  const current = user ? await api.workspaces.current() : null;
  // A read can renew the shared session. The new cookie goes out with the file.
  const cookies = api.headers.getSetCookie();
  if (!user) return new Response("Sign in first.", { status: 401 });
  if (!current) return notFound();
  const [row] = await db
    .select()
    .from(attachment)
    .where(eq(attachment.id, fileId));
  if (!row || row.workspaceId !== current.workspace.id) return notFound();
  if (!row.messageId && row.uploaderId !== user.id) return notFound();
  try {
    await readableChannel(
      db,
      {
        userId: user.id,
        workspaceId: current.workspace.id,
        isAdmin: isAdminRole(current.role),
      },
      row.channelId,
    );
  } catch {
    return notFound();
  }
  const response = await fileResponse(row);
  for (const cookie of cookies) response.headers.append("set-cookie", cookie);
  return response;
}

/** The file itself. The caller has checked who asks. */
export async function fileResponse(row: typeof attachment.$inferSelect) {
  const path = filePath(row.id);
  const info = await stat(path).catch(() => null);
  if (!info) return notFound();
  const image = isImageType(row.type);
  const encoded = encodeURIComponent(row.name);
  const headers = new Headers({
    "Content-Type": image ? row.type : "application/octet-stream",
    "Content-Length": String(info.size),
    "Content-Disposition": `${image ? "inline" : "attachment"}; filename*=UTF-8''${encoded}`,
    "Cache-Control": "private, max-age=31536000, immutable",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  return new Response(
    Readable.toWeb(createReadStream(path)) as ReadableStream<Uint8Array>,
    { headers },
  );
}
