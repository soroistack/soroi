import { messageFiles } from "~/features/inbound/server/parse-mail";
import {
  errorResponse,
  requestMailbox,
} from "~/features/mailbox/server/request-mailbox";
import { getSealed } from "~/features/storage/server/blob-store";
import { rawKey } from "~/features/threads/server/file-message";
import { openFiles, requireMessage } from "~/features/threads/server/service";
import { db } from "~/platform/db";

function disposition(name: string) {
  const plain = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return `attachment; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(name.toWellFormed())}`;
}

/** GET /api/attachment/:id/:index, or /api/attachment/:id/raw for the whole message as an .eml file. */
export async function serveAttachment(
  request: Request,
  id: string,
  part: string,
) {
  const { mailbox, headers } = await requestMailbox(request);
  if (!mailbox) return new Response("Not found", { status: 404, headers });
  try {
    const row = await requireMessage(db, mailbox, id);
    const raw = await getSealed(rawKey(row));
    const file = part === "raw" ? null : openFiles(row)[Number(part)];
    const bytes =
      part === "raw"
        ? raw
        : file && raw && (await messageFiles(raw))[Number(part)];
    if (!bytes) return new Response("Not found", { status: 404, headers });
    // Always a download with a neutral type: a file from a stranger never opens on this origin.
    headers.set("content-type", "application/octet-stream");
    headers.set(
      "content-disposition",
      disposition(file?.name ?? "message.eml"),
    );
    headers.set("content-security-policy", "sandbox; default-src 'none'");
    headers.set("x-content-type-options", "nosniff");
    headers.set("cache-control", "private, no-store");
    return new Response(new Uint8Array(bytes), { headers });
  } catch (error) {
    return errorResponse(error, headers);
  }
}
