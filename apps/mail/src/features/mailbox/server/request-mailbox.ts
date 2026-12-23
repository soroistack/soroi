import { TRPCError } from "@trpc/server";
import { ensureMailbox } from "~/features/mailbox/server/service";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

/**
 * The signed-in person's own mailbox for a plain HTTP request. It reads the session from the request
 * itself, so it works outside a TanStack request too. `headers` may renew the cookie: put them on the response.
 */
export async function requestMailbox(request: Request) {
  const headers = new Headers();
  const api = auth.withRequest(request);
  const user = await api.user();
  for (const cookie of api.headers.getSetCookie())
    headers.append("set-cookie", cookie);
  const current = user && (await api.workspaces.current());
  if (!user || !current) return { mailbox: null, headers };
  const mailbox = await ensureMailbox(db, {
    workspaceId: current.workspace.id,
    userId: user.id,
  });
  return { mailbox, headers };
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
