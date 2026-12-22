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
  if (!request.body) return fail(400, "The request has no file.");

  const fileName =
    decodeURIComponent(request.headers.get("x-file-name") ?? "") || "Untitled";
  const modified = Number(request.headers.get("x-last-modified"));
  // The browser sets a cookie. The desktop app sends its zone in a header.
  const zone =
    getCookie(TIME_ZONE_COOKIE) ?? request.headers.get("x-time-zone");
  const result = await ingest(db, {
    body: Readable.fromWeb(
      request.body as import("node:stream/web").ReadableStream<Uint8Array>,
    ),
    fileName,
    declaredType: request.headers.get("content-type") ?? "",
    lastModified:
      Number.isFinite(modified) && modified > 0 ? new Date(modified) : null,
    timeZone: zone && isValidTimeZone(zone) ? zone : "UTC",
    ownerId: user.id,
    expectedSha256: request.headers.get("x-content-sha256"),
  });
  if (result.status === "unsupported")
    return fail(415, `${fileName} is not a photo or a video.`);
  if (result.status === "too-big")
    return fail(413, `${fileName} is bigger than 8 GB.`);
  if (result.status === "changed")
    return fail(409, `${fileName} arrived different from what was sent.`);
  return Response.json(result);
}
