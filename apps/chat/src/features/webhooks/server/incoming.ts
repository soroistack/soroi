import { postFromHook } from "~/features/webhooks/server/service";
import { readSlackPayload } from "~/features/webhooks/slack-payload";
import { db } from "~/platform/db";

const MAX_REQUEST = 64 * 1024;
// Slack allows about one post a second per webhook. Bursts up to 20 pass.
const BURST = 20;
const REFILL_PER_MS = 1 / 1000;

const buckets = new Map<string, { tokens: number; at: number }>();

function allow(key: string, now = Date.now()) {
  const bucket = buckets.get(key) ?? { tokens: BURST, at: now };
  bucket.tokens = Math.min(
    BURST,
    bucket.tokens + (now - bucket.at) * REFILL_PER_MS,
  );
  bucket.at = now;
  if (bucket.tokens < 1) return false;
  bucket.tokens -= 1;
  buckets.set(key, bucket);
  if (buckets.size > 10_000) buckets.clear();
  return true;
}

// Slack answers plain text: "ok" or an error code.
const answer = (status: number, text: string) =>
  new Response(text, { status, headers: { "content-type": "text/plain" } });

async function readPayload(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_REQUEST) return "too_large";
  const type = request.headers.get("content-type") ?? "";
  try {
    // Older Slack clients send a form with the JSON in a "payload" field.
    if (type.includes("application/x-www-form-urlencoded"))
      return JSON.parse(new URLSearchParams(text).get("payload") ?? "");
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** POST /api/hooks/:secret, a Slack-compatible incoming webhook. */
export async function receiveIncoming(request: Request, secret: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(secret)) return answer(404, "no_service");
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_REQUEST) return answer(413, "payload_too_large");
  if (!allow(secret)) return answer(429, "rate_limited");
  const payload = await readPayload(request);
  if (payload === "too_large") return answer(413, "payload_too_large");
  if (payload === null) return answer(400, "invalid_payload");
  const post = readSlackPayload(payload);
  if (!post) return answer(400, "no_text");
  const outcome = await postFromHook(db, secret, post);
  return outcome.ok ? answer(200, "ok") : answer(outcome.status, outcome.code);
}
