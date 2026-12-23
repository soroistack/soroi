import { openBytes } from "@soroi/encryption";
import { and, eq } from "drizzle-orm";
import { pageAccess } from "~/features/access/server/schema";
import { file } from "~/features/files/server/schema";
import { docFiles } from "~/features/pages/doc";
import { page } from "~/features/pages/server/schema";
import { openDoc } from "~/features/pages/server/sealed-page";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";
import { keys } from "~/platform/encryption";

const UUID = /^[0-9a-f-]{36}$/;

// A shared page passes its share id, so its images show without a session.
async function sharedPageHas(shareId: string, workspaceId: string, id: string) {
  const [shared] = await db
    .select({ id: page.id, doc: page.doc })
    .from(page)
    .where(and(eq(page.shareId, shareId), eq(page.workspaceId, workspaceId)));
  return shared ? docFiles(openDoc(keys, shared)).includes(id) : false;
}

// A person a page was shared with sees the images in that page.
async function guestPageHas(userId: string, workspaceId: string, id: string) {
  const shared = await db
    .select({ id: page.id, doc: page.doc })
    .from(pageAccess)
    .innerJoin(page, eq(page.id, pageAccess.pageId))
    .where(
      and(eq(pageAccess.userId, userId), eq(page.workspaceId, workspaceId)),
    );
  return shared.some((row) => docFiles(openDoc(keys, row)).includes(id));
}

// This runs outside a TanStack request, so the session comes from the request itself.
// `cookies` gets a renewed session cookie, which the response must carry.
async function canSee(
  request: Request,
  found: { id: string; workspaceId: string; createdBy: string },
  cookies: Headers,
) {
  const api = auth.withRequest(request);
  const user = await api.user();
  for (const cookie of api.headers.getSetCookie())
    cookies.append("set-cookie", cookie);
  if (!user) return false;
  // A guest's own upload shows before the autosave puts it in the page.
  if (found.createdBy === user.id) return true;
  const workspaces = await api.workspaces.list();
  if (workspaces.some((row) => row.workspace.id === found.workspaceId))
    return true;
  return guestPageHas(user.id, found.workspaceId, found.id);
}

// Members of the file's workspace see every image. Others need a share id of a page with the image,
// or access to a page with the image.
export async function serveFile(request: Request, id: string) {
  const notFound = new Response("Not found", { status: 404 });
  if (!UUID.test(id)) return notFound;
  const [found] = await db.select().from(file).where(eq(file.id, id));
  if (!found) return notFound;

  const shareId = new URL(request.url).searchParams.get("s");
  const headers = new Headers();
  const allowed = shareId
    ? await sharedPageHas(shareId, found.workspaceId, id)
    : await canSee(request, found, headers);
  if (!allowed) return new Response("Not found", { status: 404, headers });

  headers.set("content-type", found.mime);
  headers.set("content-length", String(found.size));
  // A file never changes after upload.
  headers.set("cache-control", "private, max-age=31536000, immutable");
  headers.set("x-content-type-options", "nosniff");
  const bytes = openBytes(keys, "notes.file.bytes", found.id, found.bytes);
  return new Response(new Uint8Array(bytes), { headers });
}
