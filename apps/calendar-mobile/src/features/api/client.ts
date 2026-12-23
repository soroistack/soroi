import superjson from "superjson";
import { currentAccount, signOut } from "~/features/account/session";

// The Calendar web API: tRPC over HTTP with superjson bodies (`{ json, meta }`), so dates stay Date objects.
// Every request carries the phone's API token (`sc_…`) as `Authorization: Bearer`.

export type ApiErrorKind = "unauthorized" | "network" | "server";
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

/** Reads `{ result: { data: { json, meta } } }` or `{ error: { json: { message, data: { code } } } }`. */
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
    throw apiError("server", message || "The request failed.");
  }
  const data = (v.result as Json | undefined)?.data as
    | Parameters<typeof superjson.deserialize>[0]
    | undefined;
  return data ? superjson.deserialize(data) : undefined;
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
    throw apiError("network", "No connection to Calendar. Check the network.");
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
      : `?input=${encodeURIComponent(superjson.stringify(input))}`;
  return (await send(`${path}${search}`, { method: "GET" })) as T;
}

export async function mutate<T>(path: string, input: unknown): Promise<T> {
  return (await send(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: superjson.stringify(input),
  })) as T;
}
