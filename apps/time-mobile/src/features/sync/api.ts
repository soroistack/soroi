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

export async function request<T>(
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown } = {},
): Promise<T> {
  const account = currentAccount();
  if (!account) throw apiError("unauthorized", "Sign in first.");
  let res: Response;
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
    });
  } catch {
    throw apiError("network", "No connection to Time.");
  }
  const body = (await res.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  // A revoked or expired token: back to the welcome screen with a reason.
  if (res.status === 401 || res.status === 403) {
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
