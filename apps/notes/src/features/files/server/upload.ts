import { randomUUID } from "node:crypto";
import { sealBytes } from "@soroi/encryption";
import { and, eq } from "drizzle-orm";
import { pageAccess } from "~/features/access/server/schema";
import { IMAGE_TYPES, MAX_FILE_BYTES } from "~/features/files/file-limits";
import { file } from "~/features/files/server/schema";
import { page } from "~/features/pages/server/schema";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";
import { keys } from "~/platform/encryption";

const UUID = /^[0-9a-f-]{36}$/;

function fail(status: number, message: string) {
  return Response.json({ message }, { status });
}

// An image goes to the workspace of its page, so everyone who sees the page sees the image.
// A guest of a shared page uploads into the page's workspace.
async function targetWorkspace(userId: string, pageId: string) {
  const current = await auth.workspaces.current();
  const [found] = await db
    .select({ workspaceId: page.workspaceId, guest: pageAccess.id })
    .from(page)
    .leftJoin(
      pageAccess,
      and(eq(pageAccess.pageId, page.id), eq(pageAccess.userId, userId)),
    )
    .where(eq(page.id, pageId));
  if (!found) return null;
  if (found.workspaceId === current?.workspace.id || found.guest)
    return found.workspaceId;
  return null;
}

// Stores one image and returns its URL for the doc. Without a page id it goes to the current workspace.
export async function uploadFile(request: Request) {
  const user = await auth.user();
  if (!user) return fail(401, "Sign in first.");

  const form = await request.formData().catch(() => null);
  const pageId = form?.get("pageId");
  const workspaceId =
    typeof pageId === "string" && UUID.test(pageId)
      ? await targetWorkspace(user.id, pageId)
      : ((await auth.workspaces.current())?.workspace.id ?? null);
  if (!workspaceId) return fail(403, "You cannot add images to this page.");

  const upload = form?.get("file");
  if (!(upload instanceof File)) return fail(400, "No file in the request.");
  if (!IMAGE_TYPES.includes(upload.type)) {
    return fail(415, "Only PNG, JPEG, GIF, WebP and AVIF images work.");
  }
  if (upload.size > MAX_FILE_BYTES) {
    return fail(413, "The image is bigger than 10 MB.");
  }

  const id = randomUUID();
  const bytes = Buffer.from(await upload.arrayBuffer());
  await db.insert(file).values({
    id,
    workspaceId,
    mime: upload.type,
    size: upload.size,
    bytes: sealBytes(keys, "notes.file.bytes", id, bytes),
    createdBy: user.id,
  });
  return Response.json({ url: `/files/${id}` });
}
