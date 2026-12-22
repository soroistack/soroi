import { currentAccount, signOut } from "~/features/account/session";
import { phoneTimeZone } from "~/features/clock/clock";

// The Time server's phone routes. Every request carries the phone's token (`tm_…`) and time zone.

export type ApiErrorKind = "unauthorized" | "network" | "server" | "missing";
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

// Android waits forever on a dead connection, and one waiting request would stop every later sync.
const TIMEOUT_MS = 20_000;

export async function request<T>(
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown } = {},
): Promise<T> {
  const account = currentAccount();
  if (!account) throw apiError("unauthorized", "Sign in first.");
  let res: Response;
  let text: string;
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    res = await fetch(`${account.base}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${account.token}`,
        "X-Time-Zone": phoneTimeZone(),
        ...(init.body === undefined
          ? {}
          : { "Content-Type": "application/json" }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: abort.signal,
    });
    text = await res.text();
  } catch {
    throw apiError("network", "No connection to Time.");
  } finally {
    clearTimeout(timeout);
  }
  const body = parse<T & { error?: string }>(text);
  // A revoked or expired token: back to the welcome screen with a reason. A page from a network
  // in between has no JSON and signs nobody out.
  if ((res.status === 401 || res.status === 403) && body?.error) {
    void signOut(true);
    throw apiError("unauthorized", "Sign in again.");
  }
  if (res.status === 404) {
    throw apiError("missing", body?.error ?? "Not found.");
  }
  if (!res.ok || !body) {
    throw apiError(
      "server",
      body?.error ?? `Time answered ${res.status}. Try again later.`,
    );
  }
  return body;
}

function parse<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
