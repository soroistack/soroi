import { listAttachable, openAttachable } from "@soroi/suite/attach-files";
import { and, eq } from "drizzle-orm";
import { z } from "zod/v4";
import { pageAccess } from "~/features/access/server/schema";
import { IMAGE_TYPES, MAX_FILE_BYTES } from "~/features/files/file-limits";
import { file } from "~/features/files/server/schema";
import { page } from "~/features/pages/server/schema";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

const UUID = /^[0-9a-f-]{36}$/;
const COPY = z.object({ fileId: z.uuid(), pageId: z.uuid() });

function fail(status: number, message: string) {
  return Response.json({ message }, { status });
}

// An image goes to the workspace of its page, so everyone who sees the page sees the image.
// A guest of a shared page uploads into the page's workspace.
async function targetOf(userId: string, pageId: string) {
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
  const { workspaceId } = found;
  if (workspaceId === current?.workspace.id)
    return { workspaceId, guest: false };
  return found.guest ? { workspaceId, guest: true } : null;
}

async function currentTarget() {
  const current = await auth.workspaces.current();
  return current && { workspaceId: current.workspace.id, guest: false };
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
  { workspaceId, guest }: { workspaceId: string; guest: boolean },
  image: { mime: string; bytes: Buffer },
  createdBy: string,
) {
  // A second import sends the same images again. They keep one row. A guest may not open other
  // people's images, so theirs match only their own.
  const [same] = await db
    .select({ id: file.id })
    .from(file)
    .where(
      and(
        eq(file.workspaceId, workspaceId),
        eq(file.size, image.bytes.length),
        eq(file.mime, image.mime),
        eq(file.bytes, image.bytes),
        guest ? eq(file.createdBy, createdBy) : undefined,
      ),
    )
    .limit(1);
  if (same) return Response.json({ url: `/files/${same.id}` });
  const [saved] = await db
    .insert(file)
    .values({ ...image, workspaceId, size: image.bytes.length, createdBy })
    .returning({ id: file.id });
  return Response.json({ url: `/files/${saved!.id}` });
}

// Stores one image and returns its URL for the doc. Without a page id it goes to the current workspace.
export async function uploadFile(request: Request) {
  const user = await auth.user();
  if (!user) return fail(401, "Sign in first.");

  const form = await request.formData().catch(() => null);
  const pageId = form?.get("pageId");
  const target =
    typeof pageId === "string" && UUID.test(pageId)
      ? await targetOf(user.id, pageId)
      : await currentTarget();
  if (!target) return fail(403, "You cannot add images to this page.");

  const upload = form?.get("file");
  if (!(upload instanceof File)) return fail(400, "No file in the request.");
  const problem = refused(upload.type, upload.size);
  if (problem) return problem;
  const bytes = Buffer.from(await upload.arrayBuffer());
  return store(target, { mime: upload.type, bytes }, user.id);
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
  const target = await targetOf(user.id, pageId);
  if (!target) return fail(403, "You cannot add images to this page.");

  const found = await openAttachable(request, target.workspaceId, fileId);
  if (found instanceof Response) return found;
  const problem = refused(found.type, found.size);
  if (problem) {
    await found.body.cancel();
    return problem;
  }
  const bytes = Buffer.from(await new Response(found.body).arrayBuffer());
  return store(target, { mime: found.type, bytes }, user.id);
}
