import type { Viewer } from "~/features/accounts/accounts";
import { userByToken } from "~/features/access-tokens/server/service";
import { sessionFromHeaders } from "~/features/accounts/server/service";

export const json = (status: number, body: unknown) =>
  Response.json(body, { status });

export const apiError = (status: number, message: string) =>
  json(status, { error: message });

export const unauthorized = () => apiError(401, "Log in to continue");
export const notFound = () => apiError(404, "Not found");

type Auth =
  | { ok: true; viewer: Viewer | null; recentSignIn: boolean }
  | { ok: false };

export function bearerToken(headers: Headers) {
  const value = headers.get("authorization") ?? "";
  for (const prefix of ["Bearer ", "bearer ", "token "]) {
    if (value.startsWith(prefix)) return value.slice(prefix.length).trim();
  }
  return null;
}

// A pgt_ token logs in an API client, a session cookie the browser. A wrong token is an error, never anonymous.
export async function apiViewer(request: Request): Promise<Auth> {
  const token = bearerToken(request.headers);
  if (token?.startsWith("pgt_")) {
    const viewer = await userByToken(token);
    return viewer ? { ok: true, viewer, recentSignIn: true } : { ok: false };
  }
  if (token) return { ok: false };
  const { viewer, recentSignIn } = await sessionFromHeaders(request.headers);
  return { ok: true, viewer, recentSignIn };
}

// Requiring JSON blocks cross-site form posts, because browsers preflight a JSON request.
export async function jsonBody(
  request: Request,
): Promise<Record<string, unknown> | null> {
  const type = (request.headers.get("content-type") ?? "")
    .split(";")[0]
    ?.trim();
  if (type !== "application/json") return null;
  try {
    const body: unknown = await request.json();
    return body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function stringField(body: Record<string, unknown>, key: string) {
  const value = body[key];
  return typeof value === "string" ? value : undefined;
}
