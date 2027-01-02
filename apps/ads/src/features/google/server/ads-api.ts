import type { GoogleLogin } from "~/features/google/server/schema";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { googleUrl } from "~/features/google/server/hosts";
import {
  accessToken,
  forgetAccessToken,
} from "~/features/google/server/logins";

const API = "https://googleads.googleapis.com/v26";
const TIMEOUT = 30_000;
const CACHE_TIME = 60_000;

type Failure = {
  error?: {
    status?: string;
    message?: string;
    details?: {
      reason?: string;
      errors?: { errorCode?: Record<string, string>; message?: string }[];
    }[];
  };
};

const TEXTS: Record<string, string> = {
  CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION:
    "Google has not approved Soroi Ads for real ad accounts yet. Try again later.",
  DEVELOPER_TOKEN_NOT_APPROVED:
    "Google has not approved Soroi Ads for real ad accounts yet. Try again later.",
  CUSTOMER_NOT_ENABLED: "This Google Ads account is closed or not set up yet.",
  USER_PERMISSION_DENIED:
    "Your Google account has no access to this Google Ads account.",
  NOT_ADS_USER:
    "This Google account has no Google Ads account. Sign in with the one you use for Google Ads.",
  RESOURCE_EXHAUSTED:
    "Google limits how often Soroi Ads may ask, and the limit is reached. Try again later.",
};

function refusal(status: number, failure: Failure | null) {
  const details = failure?.error?.details ?? [];
  const codes = [
    ...details.flatMap((detail) => [
      ...(detail.errors ?? []).flatMap((row) =>
        Object.values(row.errorCode ?? {}),
      ),
      ...(detail.reason ? [detail.reason] : []),
    ]),
    failure?.error?.status ?? "",
  ];
  const known = codes.find((code) => code in TEXTS);
  if (known) {
    console.warn(`Google Ads refused a request: ${known}`);
    return new TRPCError({
      code: "PRECONDITION_FAILED",
      message: TEXTS[known],
    });
  }
  const message =
    details.flatMap((detail) => detail.errors ?? [])[0]?.message ??
    failure?.error?.message;
  console.error(
    `Google Ads refused a request: ${status} ${codes.join(" ")} ${message ?? ""}`,
  );
  return new TRPCError({
    code: "BAD_GATEWAY",
    message: "Google Ads did not answer as expected. Try again.",
  });
}

async function call<T>(
  db: DbOrTx,
  login: GoogleLogin,
  path: string,
  init: { body?: unknown; loginCustomerId?: string | null } = {},
): Promise<T> {
  const send = async () =>
    fetch(googleUrl(`${API}/${path}`), {
      method: init.body ? "POST" : "GET",
      headers: {
        authorization: `Bearer ${await accessToken(db, login)}`,
        "content-type": "application/json",
        ...(init.loginCustomerId
          ? { "login-customer-id": init.loginCustomerId }
          : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT),
    }).catch((cause: unknown) => {
      if (cause instanceof TRPCError) throw cause;
      throw new TRPCError({
        code: "BAD_GATEWAY",
        message: "Google Ads does not answer now. Try again.",
      });
    });
  let response = await send();
  if (response.status === 401) {
    forgetAccessToken(login.id);
    response = await send();
  }
  const answer = (await response.json().catch(() => null)) as T | null;
  if (!response.ok || !answer) {
    throw refusal(response.status, answer as Failure | null);
  }
  return answer;
}

export type Customer = { id: string; loginCustomerId: string | null };

const cache = new Map<string, { rows: Promise<unknown[]>; until: number }>();

export function search<Row>(
  db: DbOrTx,
  login: GoogleLogin,
  customer: Customer,
  query: string,
): Promise<Row[]> {
  const key = `${login.id} ${customer.id} ${query}`;
  const now = Date.now();
  for (const [old, entry] of cache) if (entry.until <= now) cache.delete(old);
  const cached = cache.get(key);
  if (cached) return cached.rows as Promise<Row[]>;
  const rows = allPages<Row>(db, login, customer, query);
  cache.set(key, { rows, until: now + CACHE_TIME });
  rows.catch(() => cache.delete(key));
  return rows;
}

async function allPages<Row>(
  db: DbOrTx,
  login: GoogleLogin,
  customer: Customer,
  query: string,
) {
  const rows: Row[] = [];
  let pageToken: string | undefined;
  do {
    const page = await call<{ results?: Row[]; nextPageToken?: string }>(
      db,
      login,
      `customers/${customer.id}/googleAds:search`,
      {
        body: { query, pageToken },
        loginCustomerId: customer.loginCustomerId,
      },
    );
    rows.push(...(page.results ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return rows;
}

export async function accessibleCustomers(db: DbOrTx, login: GoogleLogin) {
  const { resourceNames = [] } = await call<{ resourceNames?: string[] }>(
    db,
    login,
    "customers:listAccessibleCustomers",
  );
  return resourceNames.map((name) => name.replace("customers/", ""));
}
