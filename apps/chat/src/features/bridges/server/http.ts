import type { Failure } from "~/features/bridges/server/adapter";

const TIMEOUT_MS = 10_000;

export type Answer = {
  ok: true;
  status: number;
  headers: Headers;
  body: unknown;
};

/**
 * One request to a service's API. Errors never hold the address: Telegram's has the bot token in it.
 * A limited (429), broken (5xx) or silent service can be tried again.
 */
export async function callApi(
  service: string,
  url: string,
  init: RequestInit = {},
): Promise<Answer | Failure> {
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(url, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const text = await response.text();
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
  } catch {
    return { ok: false, error: `${service} did not answer.` };
  }
  const { status, headers } = response;
  if (status === 429) {
    const fields = body as {
      retry_after?: number;
      parameters?: { retry_after?: number };
    } | null;
    const seconds =
      fields?.parameters?.retry_after ??
      fields?.retry_after ??
      Number(headers.get("retry-after") ?? 1);
    return {
      ok: false,
      error: `${service} asks to slow down.`,
      retryAfterMs: Math.ceil(Math.max(seconds || 1, 0.1) * 1000),
    };
  }
  if (status >= 500)
    return { ok: false, error: `${service} answered HTTP ${status}.` };
  return { ok: true, status, headers, body };
}

const MAX_EVENT = 1024 * 1024;

/** The raw body of an incoming event, or null when it is too large. */
export async function eventBody(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_EVENT)
    return null;
  // A body can come without a length, so reading stops at the limit.
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  for (;;) {
    const part = await reader?.read();
    if (!part || part.done) break;
    size += part.value.byteLength;
    if (size > MAX_EVENT) {
      await reader?.cancel();
      return null;
    }
    chunks.push(part.value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
