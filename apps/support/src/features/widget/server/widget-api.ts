import { createHash } from "node:crypto";
import type { InboxRow } from "~/features/inbox/server/schema";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import {
  addCustomerMessage,
  MAX_BODY,
  setVisitorContact,
  visitorConversation,
} from "~/features/conversations/server/service";
import { inbox } from "~/features/inbox/server/schema";
import { eventStream } from "~/features/live/server/event-stream";
import { subscribeVisitor } from "~/features/live/server/live-bus";
import { workspaceMembers } from "~/features/members/server/members";
import { allowHit } from "~/features/widget/server/rate-limit";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

// The public API of the chat widget. Visitors have no account: the widget makes a random
// token, keeps it in localStorage and sends it with every call. Only its hash is stored.

const TOKEN = /^[A-Za-z0-9_-]{32,128}$/;

const sendInput = z.object({
  body: z.string().min(1).max(MAX_BODY),
  name: z.string().max(200).optional(),
  email: z.email().max(320).optional().or(z.literal("")),
  pageUrl: z.string().max(2000).optional(),
});

const contactInput = z.object({
  name: z.string().max(200).optional(),
  email: z.email().max(320),
});

function corsHeaders(origin: string | null): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, x-visitor-token",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function originAllowed(box: InboxRow, origin: string | null) {
  if (!origin || box.allowedOrigins.length === 0) return true;
  return (
    box.allowedOrigins.includes(origin) ||
    origin === new URL(env.BASE_URL).origin
  );
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function clientIp(request: Request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

async function threadFor(box: InboxRow, visitorHash: string) {
  const found = await visitorConversation(db, box.id, visitorHash);
  if (!found) return { conversation: null, messages: [] };
  const members = await workspaceMembers(db, box.workspaceId);
  const names = new Map(
    members.map((member) => [
      member.userId,
      member.name.trim().split(" ")[0] || box.name,
    ]),
  );
  return {
    conversation: {
      status: found.row.status,
      hasEmail: Boolean(found.row.customerEmail),
    },
    messages: found.messages.map((item) => ({
      id: item.id,
      author: item.author,
      name:
        item.author === "team"
          ? (item.authorId && names.get(item.authorId)) || box.name
          : null,
      body: item.body,
      createdAt: item.createdAt.toISOString(),
    })),
  };
}

export async function handleWidgetRequest(
  request: Request,
  key: string,
  action: string,
) {
  const origin = request.headers.get("origin");
  const cors = corsHeaders(origin);
  const json = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: cors });

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  const [box] = await db.select().from(inbox).where(eq(inbox.publicKey, key));
  if (!box) return json({ error: "This chat does not exist." }, 404);
  if (!originAllowed(box, origin)) {
    return json({ error: "This site may not use this chat." }, 403);
  }

  if (action === "config" && request.method === "GET") {
    return json({ name: box.name, greeting: box.greeting });
  }

  const url = new URL(request.url);
  const token =
    request.headers.get("x-visitor-token") ?? url.searchParams.get("token");
  if (!token || !TOKEN.test(token)) {
    return json({ error: "The widget sent no visitor token." }, 400);
  }
  const visitorHash = hashToken(token);

  if (action === "thread" && request.method === "GET") {
    return json(await threadFor(box, visitorHash));
  }

  if (action === "events" && request.method === "GET") {
    return eventStream(
      request,
      (send) =>
        subscribeVisitor(visitorHash, (event) => send({ kind: event.kind })),
      cors,
    );
  }

  if (action === "messages" && request.method === "POST") {
    if (
      !allowHit(`visitor:${visitorHash}`, 20, 10 * 60_000) ||
      !allowHit(`ip:${clientIp(request)}`, 60, 10 * 60_000)
    ) {
      return json({ error: "Too many messages. Wait a few minutes." }, 429);
    }
    const parsed = sendInput.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return json({ error: "Write a message." }, 400);
    const latest = await visitorConversation(db, box.id, visitorHash);
    // A closed conversation stays closed: the next question starts a new one.
    const openId =
      latest && latest.row.status === "open" ? latest.row.id : null;
    await addCustomerMessage(db, box, {
      body: parsed.data.body,
      source: "chat",
      conversationId: openId,
      customerName: parsed.data.name ?? null,
      customerEmail: parsed.data.email || null,
      visitorHash,
      pageUrl: parsed.data.pageUrl ?? origin ?? null,
    });
    return json(await threadFor(box, visitorHash));
  }

  if (action === "contact" && request.method === "POST") {
    if (!allowHit(`ip:${clientIp(request)}`, 60, 10 * 60_000)) {
      return json({ error: "Too many requests. Wait a few minutes." }, 429);
    }
    const parsed = contactInput.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json({ error: "Check the e-mail address." }, 400);
    const latest = await visitorConversation(db, box.id, visitorHash);
    if (!latest) return json({ error: "Write a message first." }, 400);
    await setVisitorContact(db, latest.row.id, parsed.data);
    return json(await threadFor(box, visitorHash));
  }

  return json({ error: "Unknown widget call." }, 404);
}
