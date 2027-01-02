import { z } from "zod/v4";
import { unsubscribe } from "~/features/blocks/server/service";
import { db } from "~/platform/db";
import { readBody } from "~/platform/read-body";

const MAX_BYTES = 10_000;

export async function handleUnsubscribe(request: Request, id: string) {
  const body = new URLSearchParams((await readBody(request, MAX_BYTES)) ?? "");
  const known = z.uuid().safeParse(id).success && (await unsubscribe(db, id));
  if (body.has("page")) {
    return new Response(null, {
      status: 303,
      headers: { location: `/u/${encodeURIComponent(id)}` },
    });
  }
  return new Response(known ? "Unsubscribed" : "Unknown link", {
    status: known ? 200 : 404,
  });
}
