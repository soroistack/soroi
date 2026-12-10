import { TRPCError } from "@trpc/server";
import { addPdf, checkSize, replacePdf } from "~/features/pdfs/server/service";
import {
  errorResponse,
  requestActor,
} from "~/features/uploads/server/request-actor";
import { db } from "~/platform/db";

// Reads the body, but never more than `size` bytes. The PDF must be whole to count its pages.
async function readBody(body: ReadableStream<Uint8Array>, size: number) {
  const bytes = new Uint8Array(size);
  let at = 0;
  for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
    if (at + chunk.length > size) break;
    bytes.set(chunk, at);
    at += chunk.length;
  }
  if (at !== size)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "The upload stopped before the end. Try again.",
    });
  return bytes;
}

/**
 * PUT /api/upload?name=<name> adds a PDF. PUT /api/upload?replace=<id> saves over one. The body is
 * the raw PDF. The browser sends its length, so the limits apply before the first byte is read.
 * The desktop app also sends `id` (its own id for a new PDF) and `base` (see `replacePdf`).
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
    if (!request.body || !Number.isSafeInteger(size) || size <= 0)
      return Response.json(
        { message: "The upload has no length." },
        { status: 411, headers },
      );
    checkSize(size);
    const bytes = await readBody(request.body, size);
    const params = new URL(request.url).searchParams;
    const replace = params.get("replace");
    const row = replace
      ? await replacePdf(db, actor, {
          id: replace,
          bytes,
          base: params.get("base") ?? undefined,
        })
      : await addPdf(db, actor, {
          name: params.get("name") ?? "",
          bytes,
          id: params.get("id") ?? undefined,
        });
    return Response.json(
      {
        id: row.id,
        name: row.name,
        pageCount: row.pageCount,
        updatedAt: row.updatedAt,
      },
      { headers },
    );
  } catch (error) {
    return errorResponse(error, headers);
  }
}
