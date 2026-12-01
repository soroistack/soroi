import { and, eq } from "drizzle-orm";
import { file } from "~/features/files/server/schema";
import { docFiles } from "~/features/pages/doc";
import { page } from "~/features/pages/server/schema";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

const UUID = /^[0-9a-f-]{36}$/;

// A shared page passes its share id, so its images show without a session.
async function sharedPageHas(shareId: string, workspaceId: string, id: string) {
  const [shared] = await db
    .select({ doc: page.doc })
    .from(page)
    .where(and(eq(page.shareId, shareId), eq(page.workspaceId, workspaceId)));
  return shared ? docFiles(shared.doc).includes(id) : false;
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

// Members of the file's workspace see every image. Others need a share id of a page with the image.
export async function serveFile(request: Request, id: string) {
  const notFound = new Response("Not found", { status: 404 });
  if (!UUID.test(id)) return notFound;
  const [found] = await db.select().from(file).where(eq(file.id, id));
  if (!found) return notFound;

  const shareId = new URL(request.url).searchParams.get("s");
  const headers = new Headers();
  const allowed = shareId
    ? await sharedPageHas(shareId, found.workspaceId, id)
    : await isMember(request, found.workspaceId, headers);
  if (!allowed) return new Response("Not found", { status: 404, headers });

  headers.set("content-type", found.mime);
  headers.set("content-length", String(found.size));
  // A file never changes after upload.
  headers.set("cache-control", "private, max-age=31536000, immutable");
  headers.set("x-content-type-options", "nosniff");
  return new Response(new Uint8Array(found.bytes), { headers });
}
