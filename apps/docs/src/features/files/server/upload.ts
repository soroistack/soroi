import { IMAGE_TYPES, MAX_FILE_BYTES } from "~/features/files/file-limits";
import { file } from "~/features/files/server/schema";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

function fail(status: number, message: string) {
  return Response.json({ message }, { status });
}

// Stores one image for the current workspace and returns its URL for the doc.
export async function uploadFile(request: Request) {
  const user = await auth.user();
  if (!user) return fail(401, "Sign in first.");
  const current = await auth.workspaces.current();
  if (!current) return fail(403, "Pick a workspace first.");

  const form = await request.formData().catch(() => null);
  const upload = form?.get("file");
  if (!(upload instanceof File)) return fail(400, "No file in the request.");
  if (!IMAGE_TYPES.includes(upload.type)) {
    return fail(415, "Only PNG, JPEG, GIF, WebP and AVIF images work.");
  }
  if (upload.size > MAX_FILE_BYTES) {
    return fail(413, "The image is bigger than 10 MB.");
  }

  const [saved] = await db
    .insert(file)
    .values({
      workspaceId: current.workspace.id,
      mime: upload.type,
      size: upload.size,
      bytes: Buffer.from(await upload.arrayBuffer()),
      createdBy: user.id,
    })
    .returning({ id: file.id });
  return Response.json({ url: `/files/${saved!.id}` });
}
