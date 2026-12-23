import { loadAccount } from "~/features/account/account";
import { currentAccount, signOut } from "~/features/account/session";

// The Find API on the Map server (/api/find/…). Every request carries the phone's token
// (`mf_…`) as `Authorization: Bearer`. Background tasks run without the screens, so they
// read the account from SecureStore.

// "refused": the server answered 4xx, so the same request will never work.
export type ApiErrorKind = "unauthorized" | "refused" | "network" | "server";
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

export async function call<T>(
  method: "GET" | "POST",
  path: string,
  body?: unknown,
): Promise<T> {
  const account = currentAccount() ?? (await loadAccount());
  if (!account) throw apiError("unauthorized", "Sign in first.");
  let res: Response;
  try {
    const init: RequestInit = {
      method,
      headers: { Authorization: `Bearer ${account.token}` },
    };
    if (body !== undefined) {
      init.headers = {
        ...init.headers,
        "Content-Type": "application/json",
      };
      init.body = JSON.stringify(body);
    }
    res = await fetch(`${account.base}/api/find/${path}`, init);
  } catch {
    throw apiError("network", "No connection to Soroi. Check the network.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (res.status === 401) {
    // A revoked or expired token: back to the welcome screen with a reason.
    void signOut(true);
    throw apiError("unauthorized", "Sign in again.");
  }
  if (!res.ok)
    throw apiError(
      res.status < 500 ? "refused" : "server",
      data.error ?? `The server answered ${res.status}.`,
    );
  return data;
}
