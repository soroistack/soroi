import { TRPCError } from "@trpc/server";
import { ownMailboxes } from "~/features/mailbox/server/service";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

/**
 * The signed-in person's mailbox for a plain HTTP request, by the number in `?box=`. It reads the session
 * from the request itself, so it works outside a TanStack request too. `headers` may renew the cookie:
 * put them on the response.
 */
export async function requestMailbox(
  request: Request,
  number = Number(new URL(request.url).searchParams.get("box")),
) {
  const { user, headers } = await requestUser(request);
  const boxes = user ? await ownMailboxes(db, user) : [];
  return {
    mailbox: boxes.find((box) => box.number === number) ?? null,
    headers,
  };
}

export async function requestUser(request: Request) {
  const headers = new Headers();
  const api = auth.withRequest(request);
  const user = await api.user();
  for (const cookie of api.headers.getSetCookie())
    headers.append("set-cookie", cookie);
  return { user, headers };
}

const STATUS: Partial<Record<TRPCError["code"], number>> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
};

/** A JSON error for fetch callers. Errors for people keep their text, others get a fixed one. */
export function errorResponse(error: unknown, headers: Headers) {
  if (error instanceof TRPCError && STATUS[error.code])
    return Response.json(
      { message: error.message },
      { status: STATUS[error.code], headers },
    );
  console.error("Mail request failed", error);
  return Response.json(
    { message: "Something went wrong. Try again." },
    { status: 500, headers },
  );
}
