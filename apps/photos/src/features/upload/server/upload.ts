import { Readable } from "node:stream";
import { getCookie } from "@tanstack/react-start/server";
import { isValidTimeZone } from "~/features/media/dates";
import { ingest } from "~/features/media/server/ingest";
import { TIME_ZONE_COOKIE } from "~/features/session/time-zone";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

function fail(status: number, message: string) {
  return Response.json({ message }, { status });
}

// One file per request, as the raw body. The name and the file's modified time come in headers,
// so the server streams the body to disk without parsing a form.
export async function receiveUpload(request: Request) {
  const user = await auth.user();
  if (!user) return fail(401, "Sign in first.");
  const current = await auth.workspaces.current();
  if (!current) return fail(403, "Pick a workspace first.");
  if (!request.body) return fail(400, "The request has no file.");

  const fileName =
    decodeURIComponent(request.headers.get("x-file-name") ?? "") || "Untitled";
  const modified = Number(request.headers.get("x-last-modified"));
  const zone = getCookie(TIME_ZONE_COOKIE);
  const result = await ingest(db, {
    body: Readable.fromWeb(
      request.body as import("node:stream/web").ReadableStream<Uint8Array>,
    ),
    fileName,
    declaredType: request.headers.get("content-type") ?? "",
    lastModified:
      Number.isFinite(modified) && modified > 0 ? new Date(modified) : null,
    timeZone: zone && isValidTimeZone(zone) ? zone : "UTC",
    workspaceId: current.workspace.id,
    ownerId: user.id,
  });
  if (result.status === "unsupported")
    return fail(415, `${fileName} is not a photo or a video.`);
  if (result.status === "too-big")
    return fail(413, `${fileName} is bigger than 8 GB.`);
  return Response.json(result);
}
