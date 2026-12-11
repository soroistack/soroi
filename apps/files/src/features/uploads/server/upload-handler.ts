import { SizeMismatchError } from "~/features/storage/server/blob-store";
import {
  errorResponse,
  requestActor,
} from "~/features/uploads/server/request-actor";
import { addFile, replaceFile } from "~/features/uploads/server/upload";
import { db } from "~/platform/db";

/**
 * PUT /api/upload?parentId=<id>&name=<name>, or ?replace=<id> for a new version. The body is the
 * raw file. The browser sends its length, so the limits apply before the first byte is stored.
 */
export async function handleUpload(request: Request) {
  const headers = new Headers();
  try {
    const actor = await requestActor(request, headers);
    if (!actor)
      return Response.json(
        { message: "Sign in first." },
        { status: 401, headers },
      );
    const size = Number(request.headers.get("content-length"));
    if (!request.body || !Number.isSafeInteger(size) || size < 0)
      return Response.json(
        { message: "The upload has no length." },
        { status: 411, headers },
      );
    const params = new URL(request.url).searchParams;
    const declaredType = request.headers.get("content-type") ?? "";
    const replace = params.get("replace");
    const result = replace
      ? await replaceFile(db, actor, {
          id: replace,
          declaredType,
          size,
          body: request.body,
        })
      : await addFile(db, actor, {
          parentId: params.get("parentId") || null,
          name: params.get("name") ?? "",
          declaredType,
          size,
          body: request.body,
        });
    return Response.json(result, { headers });
  } catch (error) {
    if (error instanceof SizeMismatchError)
      return Response.json(
        { message: "The upload stopped before the end. Try again." },
        { status: 400, headers },
      );
    return errorResponse(error, headers);
  }
}
