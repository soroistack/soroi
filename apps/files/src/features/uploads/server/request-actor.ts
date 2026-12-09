import type { Actor } from "~/features/nodes/server/access";
import { TRPCError } from "@trpc/server";
import { auth } from "~/platform/auth";

/**
 * The actor of a plain HTTP request: a link visitor with `?s=<token>`, else the signed-in member.
 * It reads the session from the request itself, so it works outside a TanStack request too.
 * Renewed session cookies go into `cookies`, which the response must carry.
 */
export async function requestActor(
  request: Request,
  cookies: Headers,
): Promise<Actor | null> {
  const token = new URL(request.url).searchParams.get("s");
  if (token) return { kind: "link", token };
  const api = auth.withRequest(request);
  const user = await api.user();
  for (const cookie of api.headers.getSetCookie())
    cookies.append("set-cookie", cookie);
  if (!user) return null;
  const current = await api.workspaces.current();
  if (!current) return null;
  return {
    kind: "member",
    userId: user.id,
    workspaceId: current.workspace.id,
  };
}

const STATUS: Partial<Record<TRPCError["code"], number>> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  PAYLOAD_TOO_LARGE: 413,
};

/** A JSON error for fetch callers. TRPC errors keep their text, others get a fixed one. */
export function errorResponse(error: unknown, headers = new Headers()) {
  if (error instanceof TRPCError && STATUS[error.code]) {
    return Response.json(
      { message: error.message },
      { status: STATUS[error.code], headers },
    );
  }
  console.error("Files request failed", error);
  return Response.json(
    { message: "Something went wrong. Try again." },
    { status: 500, headers },
  );
}
