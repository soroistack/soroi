import type { StoredFile } from "~/features/files/file-limits";
import { listAttachable, openAttachable } from "@soroi/suite/attach-files";
import { z } from "zod/v4";
import { auth } from "~/features/accounts/server/auth";
import {
  FILE_TOO_BIG,
  IMAGE_TYPES,
  MAX_FILE_BYTES,
} from "~/features/files/file-limits";
import { file } from "~/features/files/server/schema";
import { db } from "~/platform/db";

const COPY = z.object({ fileId: z.uuid() });

function fail(status: number, message: string) {
  return Response.json({ message }, { status });
}

// The name is the last part of the URL, so the browser saves the file under it.
function fileUrl(id: string, name: string) {
  const part = encodeURIComponent(name).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16)}`,
  );
  return `/files/${id}/${part}`;
}

// No path parts and no control characters.
function cleanName(name: string) {
  const clean = [...name.trim()]
    .filter((char) => char.charCodeAt(0) >= 32 && char !== "/" && char !== "\\")
    .slice(-200)
    .join("");
  return clean || "file";
}

interface Member {
  userId: string;
  workspaceId: string;
}

async function store(
  member: Member,
  upload: { name: string; mime: string; bytes: Buffer },
) {
  const { mime, bytes } = upload;
  const id = crypto.randomUUID();
  await db.insert(file).values({
    id,
    workspaceId: member.workspaceId,
    mime,
    size: bytes.length,
    bytes,
    createdBy: member.userId,
  });
  const name = IMAGE_TYPES.includes(mime) ? null : cleanName(upload.name);
  const stored: StoredFile = {
    url: name === null ? `/files/${id}` : fileUrl(id, name),
    name,
  };
  return Response.json(stored);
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

/** Stores one file in the active workspace and returns its URL for the text. */
export function uploadFile(request: Request) {
  return asMember(request, async (member) => {
    const form = await request.formData().catch(() => null);
    const upload = form?.get("file");
    if (!(upload instanceof File)) return fail(400, "No file in the request.");
    if (upload.size > MAX_FILE_BYTES) return fail(413, FILE_TOO_BIG);
    return store(member, {
      name: upload.name,
      mime: upload.type,
      bytes: Buffer.from(await upload.arrayBuffer()),
    });
  });
}

/** What the person can pick in Soroi Files, in the active workspace. */
export function listFromFiles(request: Request) {
  return asMember(request, (member) =>
    listAttachable(request, member.workspaceId),
  );
}

/** Copies one file from Soroi Files, which checks that the person may open it in this workspace. */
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
    if (found.size > MAX_FILE_BYTES) {
      await found.body.cancel();
      return fail(413, FILE_TOO_BIG);
    }
    return store(member, {
      name: found.name,
      mime: found.type,
      bytes: Buffer.from(await new Response(found.body).arrayBuffer()),
    });
  });
}
