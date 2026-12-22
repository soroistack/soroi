import { listAttachable, openAttachable } from "@soroi/suite/attach-files";
import { z } from "zod/v4";
import { auth } from "~/features/accounts/server/auth";
import {
  IMAGE_TOO_BIG,
  IMAGE_TYPES,
  MAX_FILE_BYTES,
  WRONG_IMAGE_TYPE,
} from "~/features/files/file-limits";
import { file } from "~/features/files/server/schema";
import { db } from "~/platform/db";

const COPY = z.object({ fileId: z.uuid() });

function fail(status: number, message: string) {
  return Response.json({ message }, { status });
}

/** The answer for a file that cannot be in a text, or null when it can. */
function refused(type: string, size: number) {
  if (!IMAGE_TYPES.includes(type)) return fail(415, WRONG_IMAGE_TYPE);
  if (size > MAX_FILE_BYTES) return fail(413, IMAGE_TOO_BIG);
  return null;
}

interface Member {
  userId: string;
  workspaceId: string;
}

async function store(member: Member, mime: string, bytes: Buffer) {
  const id = crypto.randomUUID();
  await db.insert(file).values({
    id,
    workspaceId: member.workspaceId,
    mime,
    size: bytes.length,
    bytes,
    createdBy: member.userId,
  });
  return Response.json({ url: `/files/${id}` });
}

// Runs `answer` for a signed-in person in the active workspace.
async function asMember(
  request: Request,
  answer: (member: Member) => Promise<Response>,
) {
  const api = auth.withRequest(request);
  const user = await api.user();
  const current = user ? await api.workspaces.current() : null;
  const response = !user
    ? fail(401, "Sign in first.")
    : !current
      ? fail(403, "Pick a workspace first.")
      : await answer({ userId: user.id, workspaceId: current.workspace.id });
  // A renewed session cookie must go out with every answer.
  for (const cookie of api.headers.getSetCookie())
    response.headers.append("set-cookie", cookie);
  return response;
}

/** Stores one image in the active workspace and returns its URL for the text. */
export function uploadFile(request: Request) {
  return asMember(request, async (member) => {
    const form = await request.formData().catch(() => null);
    const upload = form?.get("file");
    if (!(upload instanceof File)) return fail(400, "No file in the request.");
    const problem = refused(upload.type, upload.size);
    if (problem) return problem;
    const bytes = Buffer.from(await upload.arrayBuffer());
    return store(member, upload.type, bytes);
  });
}

/** What the person can pick in Soroi Files, in the active workspace. */
export function listFromFiles(request: Request) {
  return asMember(request, (member) =>
    listAttachable(request, member.workspaceId),
  );
}

/** Copies one image from Soroi Files, which checks that the person may open it in this workspace. */
export function copyFromFiles(request: Request) {
  return asMember(request, async (member) => {
    const input = COPY.safeParse(await request.json().catch(() => null));
    if (!input.success) return fail(400, "Pick a file.");
    const found = await openAttachable(
      request,
      member.workspaceId,
      input.data.fileId,
    );
    if (found instanceof Response) return found;
    const problem = refused(found.type, found.size);
    if (problem) {
      await found.body.cancel();
      return problem;
    }
    const bytes = Buffer.from(await new Response(found.body).arrayBuffer());
    return store(member, found.type, bytes);
  });
}
