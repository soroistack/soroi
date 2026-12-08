import { Readable } from "node:stream";
import { ingest } from "~/features/media/server/ingest";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

function fail(status: number, message: string) {
  return Response.json({ message }, { status });
}

// One file per request, as the raw body. The name comes in a header, so the server streams
// the body to disk without parsing a form.
export async function receiveUpload(request: Request) {
  const user = await auth.user();
  if (!user) return fail(401, "Sign in first.");
  if (!request.body) return fail(400, "The request has no file.");
  const fileName =
    decodeURIComponent(request.headers.get("x-file-name") ?? "") || "file";
  const result = await ingest(db, {
    body: Readable.fromWeb(
      request.body as import("node:stream/web").ReadableStream<Uint8Array>,
    ),
    fileName,
    declaredType: request.headers.get("content-type") ?? "",
    ownerId: user.id,
  });
  if (result.status === "unsupported")
    return fail(415, `${fileName} is not an image or a video.`);
  if (result.status === "too-big")
    return fail(
      413,
      `${fileName} is bigger than ${Math.round(result.limit / 1024 / 1024)} MB.`,
    );
  if (result.status === "unreadable")
    return fail(422, `Feed could not read ${fileName}.`);
  return Response.json(result);
}
