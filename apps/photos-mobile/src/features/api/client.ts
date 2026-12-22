import type { Account } from "~/features/account/account";
import { currentAccount, signOut } from "~/features/account/session";
import { privateHeaders } from "~/features/private/unlock";

// The Photos web API: tRPC over HTTP with superjson bodies, as the desktop apps call it. Every
// request carries the phone's token (`ph_…`) as `Authorization: Bearer`.

export class SignedOutError extends Error {}

type TrpcAnswer = {
  result?: { data?: { json?: unknown } };
  error?: { json?: { message?: string; data?: { code?: string } } };
};

export function authHeaders(account: Account): Record<string, string> {
  return { Authorization: `Bearer ${account.token}` };
}

function account() {
  const found = currentAccount();
  if (!found) throw new SignedOutError("Sign in first.");
  return found;
}

// A refused token signs the phone out, so the welcome screen asks to sign in again.
function signedOut(): never {
  void signOut(true);
  throw new SignedOutError("Sign in again.");
}

// A wrong Private password is also UNAUTHORIZED. It must not sign the phone out.
const PASSWORD_CHECKS = new Set(["private.unlock"]);

async function read<T>(path: string, res: Response): Promise<T> {
  const ownToken = !PASSWORD_CHECKS.has(path);
  if (res.status === 401 && ownToken) signedOut();
  const body = (await res.json().catch(() => null)) as TrpcAnswer | null;
  if (!body) throw new Error(`Soroi Photos answered ${res.status}.`);
  if (body.error) {
    const code = body.error.json?.data?.code;
    if (code === "UNAUTHORIZED" && ownToken) signedOut();
    throw Object.assign(
      new Error(body.error.json?.message ?? "The request failed."),
      { code },
    );
  }
  return body.result?.data?.json as T;
}

export async function query<T>(path: string, input?: unknown): Promise<T> {
  const found = account();
  const search =
    input === undefined
      ? ""
      : `?input=${encodeURIComponent(JSON.stringify({ json: input }))}`;
  return read<T>(
    path,
    await fetch(`${found.base}/api/trpc/${path}${search}`, {
      headers: { ...authHeaders(found), ...privateHeaders() },
    }),
  );
}

export async function mutate<T>(path: string, input?: unknown): Promise<T> {
  const found = account();
  return read<T>(
    path,
    await fetch(`${found.base}/api/trpc/${path}`, {
      method: "POST",
      headers: {
        ...authHeaders(found),
        ...privateHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ json: input ?? null }),
    }),
  );
}
