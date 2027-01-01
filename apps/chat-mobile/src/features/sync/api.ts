import type { Account } from "~/features/account/account";
import { currentAccount, signOut } from "~/features/account/session";

// The Chat web API: tRPC over HTTP with superjson bodies, as the web app calls it. Every request
// carries the phone's token (`ch_…`, bound to one workspace) as `Authorization: Bearer`.

// network: no answer, or a proxy answered while the server restarts. Try again later.
// failed: the server had a fault (5xx). It says nothing about the request or the account.
// refused: the server read the request and said no. The message is for people.
export type ApiErrorKind = "network" | "failed" | "refused" | "signedOut";

function apiError(kind: ApiErrorKind, message: string, status?: number) {
  return Object.assign(new Error(message), { kind, status });
}

export function isApiError(error: unknown, kind: ApiErrorKind) {
  return error instanceof Error && "kind" in error && error.kind === kind;
}

/** The person may not use this workspace any more. */
export function isForbidden(error: unknown) {
  return (
    isApiError(error, "refused") &&
    (error as { status?: number }).status === 403
  );
}

const OFFLINE = "No connection. Try again when you are online.";

export function authHeaders(account: Account) {
  return { Authorization: `Bearer ${account.token}` };
}

type TrpcAnswer = {
  result?: { data?: { json?: unknown } };
  error?: { json?: { message?: string; data?: { code?: string } } };
};

async function request(path: string, init: RequestInit) {
  const account = currentAccount();
  if (!account) throw apiError("signedOut", "Sign in first.");
  let res: Response;
  try {
    res = await fetch(account.base + path, {
      ...init,
      headers: { ...init.headers, ...authHeaders(account) },
    });
  } catch {
    throw apiError("network", OFFLINE);
  }
  if (res.status === 401) {
    // The token expired or was revoked. A new sign-in may have replaced it while the request ran.
    if (currentAccount() === account) void signOut(true);
    throw apiError("signedOut", "Sign in again.");
  }
  const body = (await res.json().catch(() => null)) as unknown;
  // Someone else may have signed in while the request ran. The answer is not theirs.
  if (currentAccount() !== account)
    throw apiError("signedOut", "Sign in again.");
  if (body === null) throw apiError("network", OFFLINE);
  return { status: res.status, body };
}

async function call<T>(path: string, init: RequestInit): Promise<T> {
  const { status, body } = await request(`/api/trpc/${path}`, init);
  const answer = body as TrpcAnswer;
  if (answer.error) {
    const message = answer.error.json?.message ?? "Something went wrong.";
    throw apiError(status >= 500 ? "failed" : "refused", message, status);
  }
  return answer.result?.data?.json as T;
}

export function query<T>(path: string, input?: unknown) {
  const search =
    input === undefined
      ? ""
      : `?input=${encodeURIComponent(JSON.stringify({ json: input }))}`;
  return call<T>(path + search, {});
}

export function mutate<T>(path: string, input: unknown) {
  return call<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ json: input }),
  });
}

export async function endSignIn() {
  await request("/api/mobile/sign-out", { method: "POST" }).catch(() => {});
}

/** Sends one file as the raw body and returns its id. */
export async function upload(headers: Record<string, string>, file: Blob) {
  const { status, body } = await request("/api/files", {
    method: "POST",
    headers,
    body: file,
  });
  const answer = body as { id?: string; message?: string };
  if (status >= 400 || !answer.id)
    throw apiError("refused", answer.message ?? "The file was not uploaded.");
  return answer.id;
}
