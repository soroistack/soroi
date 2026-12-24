import { auth } from "~/features/accounts/server/auth";
import {
  IMAGE_TOO_BIG,
  IMAGE_TYPES,
  MAX_FILE_BYTES,
  WRONG_IMAGE_TYPE,
} from "~/features/files/file-limits";
import { file } from "~/features/files/server/schema";
import { db } from "~/platform/db";

// Stores one image in the active workspace and returns its URL for the text.
export async function uploadFile(request: Request) {
  const api = auth.withRequest(request);
  // A renewed session cookie must go out with every answer.
  const fail = (status: number, message: string) =>
    Response.json({ message }, { status, headers: api.headers });
  const user = await api.user();
  if (!user) return fail(401, "Sign in first.");
  const current = await api.workspaces.current();
  if (!current) return fail(403, "Pick a workspace first.");

  const form = await request.formData().catch(() => null);
  const upload = form?.get("file");
  if (!(upload instanceof File)) return fail(400, "No file in the request.");
  if (!IMAGE_TYPES.includes(upload.type)) return fail(415, WRONG_IMAGE_TYPE);
  if (upload.size > MAX_FILE_BYTES) return fail(413, IMAGE_TOO_BIG);

  const id = crypto.randomUUID();
  await db.insert(file).values({
    id,
    workspaceId: current.workspace.id,
    mime: upload.type,
    size: upload.size,
    bytes: Buffer.from(await upload.arrayBuffer()),
    createdBy: user.id,
  });
  return Response.json({ url: `/files/${id}` }, { headers: api.headers });
}
