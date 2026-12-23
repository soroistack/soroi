import { PART_BYTES } from "~/features/imports/part-size";
import { addPart } from "~/features/imports/server/service";
import {
  errorResponse,
  requestMailbox,
} from "~/features/mailbox/server/request-mailbox";
import { db } from "~/platform/db";

/** PUT /api/import-part?import=<id>&part=<number>. The body is 8 MB of the file, the last part less. */
export async function uploadPart(request: Request) {
  const { mailbox, headers } = await requestMailbox(request);
  if (!mailbox)
    return Response.json(
      { message: "Sign in first." },
      { status: 401, headers },
    );
  if (Number(request.headers.get("content-length") ?? 0) > PART_BYTES)
    return Response.json(
      { message: "This part is too large." },
      { status: 413, headers },
    );
  const query = new URL(request.url).searchParams;
  try {
    const result = await addPart(
      db,
      mailbox,
      query.get("import") ?? "",
      Number(query.get("part")),
      Buffer.from(await request.arrayBuffer()),
    );
    return Response.json(result, { headers });
  } catch (error) {
    return errorResponse(error, headers);
  }
}
