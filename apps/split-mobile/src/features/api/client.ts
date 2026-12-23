import { currentAccount, signOut } from "~/features/account/session";

// The Split web API: tRPC over HTTP with superjson bodies (`{ json }`).
// Every request carries the phone's API token (`sp_…`) as `Authorization: Bearer`.

// conflict: someone else changed the entry after the form opened.
export type ApiErrorKind = "unauthorized" | "network" | "server" | "conflict";
export type ApiError = Error & { kind: ApiErrorKind };

export function apiError(kind: ApiErrorKind, message: string): ApiError {
  return Object.assign(new Error(message), { kind });
}

export function isApiError(
  error: unknown,
  kind?: ApiErrorKind,
): error is ApiError {
  return (
    error instanceof Error &&
    "kind" in error &&
    (kind === undefined || error.kind === kind)
  );
}

type Json = Record<string, unknown>;

/** Reads `{ result: { data: { json } } }` or `{ error: { json: { message, data: { code } } } }`. */
export function trpcResult(status: number, body: string): unknown {
  if (status === 401) throw apiError("unauthorized", "Sign in again.");
  let v: Json;
  try {
    v = JSON.parse(body) as Json;
  } catch {
    throw apiError("server", `The server answered ${status}.`);
  }
  if (v.error) {
    const e = ((v.error as Json).json ?? v.error ?? {}) as Json;
    if ((e.data as Json | undefined)?.code === "UNAUTHORIZED")
      throw apiError("unauthorized", "Sign in again.");
    const message = typeof e.message === "string" ? e.message : "";
    const code = (e.data as Json | undefined)?.code;
    throw apiError(
      code === "CONFLICT" ? "conflict" : "server",
      message || "The request failed.",
    );
  }
  return ((v.result as Json | undefined)?.data as Json | undefined)?.json;
}

async function send(path: string, init: RequestInit) {
  const account = currentAccount();
  if (!account) throw apiError("unauthorized", "Sign in first.");
  let res: Response;
  try {
    res = await fetch(`${account.base}/api/trpc/${path}`, {
      ...init,
      headers: {
        ...init.headers,
        Authorization: `Bearer ${account.token}`,
      },
    });
  } catch {
    throw apiError("network", "No connection to Split. Check the network.");
  }
  try {
    return trpcResult(res.status, await res.text());
  } catch (error) {
    // A revoked or expired token: back to the welcome screen with a reason.
    if (isApiError(error, "unauthorized")) void signOut(true);
    throw error;
  }
}

export async function query<T>(path: string, input?: unknown): Promise<T> {
  const search =
    input === undefined
      ? ""
      : `?input=${encodeURIComponent(JSON.stringify({ json: input }))}`;
  return (await send(`${path}${search}`, { method: "GET" })) as T;
}

export async function mutate<T>(path: string, input: unknown): Promise<T> {
  return (await send(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ json: input }),
  })) as T;
}
