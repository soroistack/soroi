import {
  addDraftFile,
  MAX_FILES_BYTES,
} from "~/features/compose/server/service";
import {
  errorResponse,
  requestMailbox,
} from "~/features/mailbox/server/request-mailbox";
import { db } from "~/platform/db";

/** PUT /api/draft-file?draft=<id>&name=<name>. The body is the file. */
export async function uploadDraftFile(request: Request) {
  const { mailbox, headers } = await requestMailbox(request);
  if (!mailbox)
    return Response.json(
      { message: "Sign in first." },
      { status: 401, headers },
    );
  const query = new URL(request.url).searchParams;
  if (Number(request.headers.get("content-length") ?? 0) > MAX_FILES_BYTES)
    return Response.json(
      { message: "Gmail takes at most 25 MB of attachments in one mail." },
      { status: 413, headers },
    );
  try {
    const file = await addDraftFile(db, mailbox, query.get("draft") ?? "", {
      name: (query.get("name") || "Attachment").slice(0, 200),
      type: request.headers.get("content-type") || "application/octet-stream",
      bytes: Buffer.from(await request.arrayBuffer()),
    });
    return Response.json(file, { headers });
  } catch (error) {
    return errorResponse(error, headers);
  }
}
