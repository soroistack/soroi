import { randomUUID } from "node:crypto";
import { sealBytes } from "@soroi/encryption";
import { listAttachable, openAttachable } from "@soroi/suite/attach-files";
import { and, eq } from "drizzle-orm";
import { z } from "zod/v4";
import { pageAccess } from "~/features/access/server/schema";
import { IMAGE_TYPES, MAX_FILE_BYTES } from "~/features/files/file-limits";
import { file } from "~/features/files/server/schema";
import { page } from "~/features/pages/server/schema";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";
import { keys } from "~/platform/encryption";

const UUID = /^[0-9a-f-]{36}$/;
const COPY = z.object({ fileId: z.uuid(), pageId: z.uuid() });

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

/** The answer for a file that cannot be in a page, or null when it can. */
function refused(type: string, size: number) {
  if (!IMAGE_TYPES.includes(type))
    return fail(415, "Only PNG, JPEG, GIF, WebP and AVIF images work.");
  if (size > MAX_FILE_BYTES)
    return fail(413, "The image is bigger than 10 MB.");
  return null;
}

async function store(
  image: { workspaceId: string; mime: string; bytes: Buffer },
  createdBy: string,
) {
  const id = randomUUID();
  await db.insert(file).values({
    id,
    workspaceId: image.workspaceId,
    mime: image.mime,
    size: image.bytes.length,
    bytes: sealBytes(keys, "notes.file.bytes", id, image.bytes),
    createdBy,
  });
  return Response.json({ url: `/files/${id}` });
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
  const problem = refused(upload.type, upload.size);
  if (problem) return problem;
  const bytes = Buffer.from(await upload.arrayBuffer());
  return store({ workspaceId, mime: upload.type, bytes }, user.id);
}

/** What the person can pick in Soroi Files, in the current workspace. */
export async function listFromFiles(request: Request) {
  if (!(await auth.user())) return fail(401, "Sign in first.");
  const current = await auth.workspaces.current();
  if (!current) return fail(403, "Pick a workspace first.");
  return listAttachable(request, current.workspace.id);
}

// Copies one image from Soroi Files into the page's workspace. Files checks that the person is in
// that workspace and may open the file, so a guest of the page gets nothing.
export async function copyFromFiles(request: Request) {
  const user = await auth.user();
  if (!user) return fail(401, "Sign in first.");
  const input = COPY.safeParse(await request.json().catch(() => null));
  if (!input.success) return fail(400, "Pick a file.");
  const { fileId, pageId } = input.data;
  const workspaceId = await targetWorkspace(user.id, pageId);
  if (!workspaceId) return fail(403, "You cannot add images to this page.");

  const found = await openAttachable(request, workspaceId, fileId);
  if (found instanceof Response) return found;
  const problem = refused(found.type, found.size);
  if (problem) {
    await found.body.cancel();
    return problem;
  }
  const bytes = Buffer.from(await new Response(found.body).arrayBuffer());
  return store({ workspaceId, mime: found.type, bytes }, user.id);
}
