import { and, eq } from "drizzle-orm";
import { docFiles } from "~/features/documents/doc";
import { document } from "~/features/documents/server/schema";
import { file } from "~/features/files/server/schema";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

const UUID = /^[0-9a-f-]{36}$/;

// A shared document passes its share id, so its images show without a session.
async function sharedDocumentHas(
  shareId: string,
  workspaceId: string,
  id: string,
) {
  const [shared] = await db
    .select({ body: document.body })
    .from(document)
    .where(
      and(eq(document.shareId, shareId), eq(document.workspaceId, workspaceId)),
    );
  return shared ? docFiles(shared.body).includes(id) : false;
}

// This runs outside a TanStack request, so the session comes from the request itself.
// `cookies` gets a renewed session cookie, which the response must carry.
async function isMember(
  request: Request,
  workspaceId: string,
  cookies: Headers,
) {
  const api = auth.withRequest(request);
  const user = await api.user();
  for (const cookie of api.headers.getSetCookie())
    cookies.append("set-cookie", cookie);
  if (!user) return false;
  const workspaces = await api.workspaces.list();
  return workspaces.some((row) => row.workspace.id === workspaceId);
}

// Members of the file's workspace see every image. Others need a share id of a document with the image.
export async function serveFile(request: Request, id: string) {
  const notFound = new Response("Not found", { status: 404 });
  if (!UUID.test(id)) return notFound;
  const [found] = await db.select().from(file).where(eq(file.id, id));
  if (!found) return notFound;

  const shareId = new URL(request.url).searchParams.get("s");
  const headers = new Headers();
  const allowed = shareId
    ? await sharedDocumentHas(shareId, found.workspaceId, id)
    : await isMember(request, found.workspaceId, headers);
  if (!allowed) return new Response("Not found", { status: 404, headers });

  headers.set("content-type", found.mime);
  headers.set("content-length", String(found.size));
  // A file never changes after upload.
  headers.set("cache-control", "private, max-age=31536000, immutable");
  headers.set("x-content-type-options", "nosniff");
  return new Response(new Uint8Array(found.bytes), { headers });
}
