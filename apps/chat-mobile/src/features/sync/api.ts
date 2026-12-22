import type { Account } from "~/features/account/account";
import { currentAccount, signOut } from "~/features/account/session";

// The Chat web API: tRPC over HTTP with superjson bodies, as the web app calls it. Every request
// carries the phone's token (`ch_…`, bound to one workspace) as `Authorization: Bearer`.

// network: no answer, or a proxy answered while the server restarts. Try again later.
// refused: the server read the request and said no. The message is for people.
export type ApiErrorKind = "network" | "refused" | "signedOut";

function apiError(kind: ApiErrorKind, message: string) {
  return Object.assign(new Error(message), { kind });
}

export function isApiError(error: unknown, kind: ApiErrorKind) {
  return error instanceof Error && "kind" in error && error.kind === kind;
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
  if (body === null) throw apiError("network", OFFLINE);
  return { ok: res.ok, body };
}

async function call<T>(path: string, init: RequestInit): Promise<T> {
  const { body } = await request(`/api/trpc/${path}`, init);
  const answer = body as TrpcAnswer;
  if (answer.error) {
    const message = answer.error.json?.message ?? "Something went wrong.";
    throw apiError("refused", message);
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

/** Sends one file as the raw body and returns its id. */
export async function upload(headers: Record<string, string>, file: Blob) {
  const { ok, body } = await request("/api/files", {
    method: "POST",
    headers,
    body: file,
  });
  const answer = body as { id?: string; message?: string };
  if (!ok || !answer.id)
    throw apiError("refused", answer.message ?? "The file was not uploaded.");
  return answer.id;
}
