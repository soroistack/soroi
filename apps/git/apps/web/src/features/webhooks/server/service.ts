import { createHmac } from "node:crypto";
import { and, desc, eq, notInArray } from "drizzle-orm";
import { webhookDeliveries, webhooks } from "~/features/webhooks/server/schema";
import { WEBHOOK_EVENTS } from "~/features/webhooks/webhooks";
import { db } from "~/platform/db";
import { pinnedFetch } from "~/platform/outbound-fetch";
import { PRIVATE_ADDRESS } from "~/platform/pinned-address";

type Hook = typeof webhooks.$inferSelect;

export interface HookInput {
  url?: string;
  secret?: string;
  events?: unknown;
}

function validUrl(raw: string) {
  try {
    const url = new URL(raw);
    return (
      (url.protocol === "http:" || url.protocol === "https:") && url.host !== ""
    );
  } catch {
    return false;
  }
}

export async function createHook(repoId: number, input: HookInput) {
  const url = (input.url ?? "").trim();
  if (!validUrl(url))
    return {
      ok: false as const,
      status: 400 as const,
      message: "Enter an http or https URL",
    };
  const asked = Array.isArray(input.events) ? input.events : [];
  const events = WEBHOOK_EVENTS.filter((e) => asked.includes(e));
  if (events.length === 0)
    return {
      ok: false as const,
      status: 400 as const,
      message: "Pick at least one event",
    };
  const [row] = await db
    .insert(webhooks)
    .values({
      repoId,
      url,
      secret: input.secret ?? "",
      events: events.join(","),
    })
    .returning({ id: webhooks.id });
  if (!row) throw new Error("The new webhook is missing.");
  return { ok: true as const, id: row.id };
}

export async function deleteHook(repoId: number, hookId: number) {
  await db
    .delete(webhooks)
    .where(and(eq(webhooks.id, hookId), eq(webhooks.repoId, repoId)));
}

async function hooksOf(repoId: number) {
  return db
    .select()
    .from(webhooks)
    .where(eq(webhooks.repoId, repoId))
    .orderBy(webhooks.id);
}

const eventsOf = (hook: Hook) => hook.events.split(",").filter(Boolean);
const seconds = (d: Date) => Math.floor(d.getTime() / 1000);

// The repo's hooks with their last ten deliveries, for the settings page. Secrets stay on the server.
export async function listHooks(repoId: number) {
  const hooks = await hooksOf(repoId);
  return Promise.all(
    hooks.map(async (h) => {
      const deliveries = await db
        .select()
        .from(webhookDeliveries)
        .where(eq(webhookDeliveries.webhookId, h.id))
        .orderBy(desc(webhookDeliveries.id))
        .limit(10);
      return {
        id: h.id,
        url: h.url,
        hasSecret: h.secret !== "",
        events: eventsOf(h),
        active: h.active,
        createdAt: seconds(h.createdAt),
        deliveries: deliveries.map((d) => ({
          id: d.id,
          event: d.event,
          status: d.status,
          error: d.error,
          durationMs: d.durationMs,
          createdAt: seconds(d.createdAt),
        })),
      };
    }),
  );
}

export function sign(secret: string, body: string) {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

// A short reason for the delivery list.
function networkError(error: unknown) {
  const cause =
    error instanceof Error && error.cause instanceof Error
      ? error.cause.message
      : "";
  const text =
    error instanceof Error
      ? `${error.name} ${error.message} ${cause}`
      : String(error);
  if (text.includes(PRIVATE_ADDRESS)) return PRIVATE_ADDRESS;
  if (text.includes("TimeoutError") || text.includes("timed out"))
    return "Timed out after 10 s";
  if (/ECONNREFUSED|Connection refused|ConnectionRefused/i.test(text))
    return "Connection refused";
  if (/ENOTFOUND|getaddrinfo|DNS|not found/i.test(text))
    return "Host not found";
  if (/certificate|CERT|TLS|SSL/i.test(text))
    return "TLS certificate not trusted";
  return "Could not connect";
}

async function post(
  hook: Hook,
  event: string,
  deliveryId: number,
  body: string,
) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "user-agent": "PlainGit-Hookshot",
    "x-plaingit-event": event,
    "x-plaingit-delivery": String(deliveryId),
  };
  if (hook.secret) {
    const signature = sign(hook.secret, body);
    headers["x-plaingit-signature-256"] = signature;
    // The GitHub header name lets existing receivers check the signature without changes.
    headers["x-hub-signature-256"] = signature;
  }
  try {
    // A redirect could point the request at an internal address, so it is not followed.
    const res = await pinnedFetch(hook.url, {
      method: "POST",
      headers,
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
    await res.body?.cancel();
    return res.status >= 300
      ? { status: res.status, error: `${res.status} ${res.statusText}`.trim() }
      : { status: res.status, error: "" };
  } catch (error) {
    console.info("webhook delivery failed", error);
    return { status: 0, error: networkError(error) };
  }
}

async function deliver(hook: Hook, event: string, body: string) {
  const [row] = await db
    .insert(webhookDeliveries)
    .values({ webhookId: hook.id, event })
    .returning({ id: webhookDeliveries.id });
  if (!row) return;
  const start = Date.now();
  const res = await post(hook, event, row.id, body);
  await db
    .update(webhookDeliveries)
    .set({
      status: res.status,
      error: res.error,
      durationMs: Date.now() - start,
    })
    .where(eq(webhookDeliveries.id, row.id));
  // Only the last 50 deliveries per hook are kept.
  const keep = db
    .select({ id: webhookDeliveries.id })
    .from(webhookDeliveries)
    .where(eq(webhookDeliveries.webhookId, hook.id))
    .orderBy(desc(webhookDeliveries.id))
    .limit(50);
  await db
    .delete(webhookDeliveries)
    .where(
      and(
        eq(webhookDeliveries.webhookId, hook.id),
        notInArray(webhookDeliveries.id, keep),
      ),
    );
}

// At most 8 deliveries run at once, so a burst of pushes cannot open hundreds of connections.
const maxRunning = 8;
let running = 0;
const waiting: (() => void)[] = [];

async function limited(task: () => Promise<void>) {
  if (running >= maxRunning)
    await new Promise<void>((resolve) => waiting.push(resolve));
  running++;
  try {
    await task();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

// Sends the event to every active hook of the repo that wants it. It does not wait for the deliveries.
export async function fire(repoId: number, event: string, payload: unknown) {
  const hooks = (await hooksOf(repoId)).filter(
    (h) => h.active && eventsOf(h).includes(event),
  );
  if (hooks.length === 0) return;
  const body = JSON.stringify(payload);
  for (const hook of hooks) {
    void limited(() => deliver(hook, event, body)).catch((error: unknown) => {
      console.error("webhook delivery", error);
    });
  }
}

// Sends a test event to one hook and waits for the result. Ping goes to inactive hooks too.
export async function ping(repoId: number, hookId: number, payload: unknown) {
  const [hook] = await db
    .select()
    .from(webhooks)
    .where(and(eq(webhooks.id, hookId), eq(webhooks.repoId, repoId)))
    .limit(1);
  if (hook) await deliver(hook, "ping", JSON.stringify(payload));
}
