import { createHmac } from "node:crypto";
import { env } from "~/platform/env";

export const GRAPH_VERSION = "v27.0";

const GRAPH_URL = env.META_FAKE_URL ?? "https://graph.facebook.com";

// Code null: Meta gave no answer in time, so nobody knows if the call worked. 0 is a code of Meta's.
export type GraphError = {
  code: number | null;
  subcode: number | null;
  message: string;
};
export type GraphResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: GraphError };

type GraphCall = {
  token?: string;
  method?: "GET" | "POST" | "DELETE";
  query?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
};

// The channels work only with the whole Meta app in the env.
export const metaReady = Boolean(
  env.META_APP_ID &&
  env.META_APP_SECRET &&
  env.META_WEBHOOK_VERIFY_TOKEN &&
  env.CHANNEL_TOKEN_KEY,
);

/** Calls Meta's Graph API. `appsecret_proof` makes a stolen token useless without the app secret. */
export async function graph<T>(
  path: string,
  { token, method = "GET", query, body, timeoutMs = 10_000 }: GraphCall,
): Promise<GraphResult<T>> {
  const url = new URL(`${GRAPH_URL}/${GRAPH_VERSION}/${path}`);
  for (const [name, value] of Object.entries(query ?? {}))
    url.searchParams.set(name, value);
  const headers = new Headers();
  if (token) {
    headers.set("authorization", `Bearer ${token}`);
    url.searchParams.set(
      "appsecret_proof",
      createHmac("sha256", env.META_APP_SECRET!).update(token).digest("hex"),
    );
  }
  if (body) headers.set("content-type", "application/json");
  try {
    const response = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = (await response.json()) as T & {
      error?: { code?: number; error_subcode?: number; message?: string };
    };
    if (response.ok && !data.error) return { ok: true, data };
    return {
      ok: false,
      error: {
        code: data.error?.code ?? response.status,
        subcode: data.error?.error_subcode ?? null,
        message: data.error?.message ?? `HTTP ${response.status}`,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "No answer";
    return { ok: false, error: { code: null, subcode: null, message } };
  }
}
