import { createHmac, timingSafeEqual } from "node:crypto";
import type { ChannelKind } from "~/features/channels/channel-kinds";
import type { ReceivedMessage } from "~/features/channels/server/receive";
import type { ChannelRow } from "~/features/channels/server/schema";
import type { Db } from "~/platform/db";
import { and, eq, isNotNull } from "drizzle-orm";
import { z } from "zod/v4";
import { metaReady } from "~/features/channels/server/graph";
import { readPageEvent } from "~/features/channels/server/page-events";
import { updateProfile } from "~/features/channels/server/profile";
import {
  announceChannelQuestion,
  changeCustomerRef,
  markUndelivered,
  receiveChannelMessage,
  unsendChannelMessage,
} from "~/features/channels/server/receive";
import { channel } from "~/features/channels/server/schema";
import { undeliveredText } from "~/features/channels/server/send";
import { readWhatsAppValue } from "~/features/channels/server/whatsapp-events";
import { db as defaultDb } from "~/platform/db";
import { env } from "~/platform/env";

// Meta's biggest batches are 3 MB.
const MAX_BYTES = 4 * 1024 * 1024;

const PAGE_KINDS: Record<string, ChannelKind> = {
  page: "messenger",
  instagram: "instagram",
};

const webhookSchema = z.object({
  object: z.string(),
  entry: z.array(
    z.object({
      id: z.string(),
      messaging: z.array(z.unknown()).optional(),
      changes: z
        .array(z.object({ field: z.string(), value: z.unknown() }))
        .optional(),
    }),
  ),
});

function sameText(given: string, expected: string) {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Meta opens this address once, when someone sets up the webhook in the Meta app. */
export function confirmWebhook(request: Request) {
  if (!metaReady) return new Response("Meta is not set up.", { status: 503 });
  const query = new URL(request.url).searchParams;
  const given = query.get("hub.verify_token") ?? "";
  if (
    query.get("hub.mode") !== "subscribe" ||
    !sameText(given, env.META_WEBHOOK_VERIFY_TOKEN!)
  )
    return new Response("Wrong verify token.", { status: 403 });
  return new Response(query.get("hub.challenge"), {
    headers: { "content-type": "text/plain" },
  });
}

async function readLimited(request: Request) {
  const chunks: Uint8Array[] = [];
  let size = 0;
  // Node reads streams this way, but the DOM types do not know it.
  const stream = request.body as unknown as AsyncIterable<Uint8Array> | null;
  for await (const chunk of stream ?? []) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

// Meta signs the bytes it sends, so the check runs on the raw body.
function signatureFits(header: string | null, body: Buffer) {
  const expected = createHmac("sha256", env.META_APP_SECRET!)
    .update(body)
    .digest("hex");
  return sameText(header ?? "", `sha256=${expected}`);
}

// Postgres refuses these characters. One such message would give a 500 again and again, until
// Meta turns the webhook off for everyone.
function storable(_key: string, value: unknown) {
  return typeof value === "string"
    ? Buffer.from(value.replaceAll(String.fromCharCode(0), "")).toString("utf8")
    : value;
}

async function connectedChannel(db: Db, kind: ChannelKind, externalId: string) {
  const [row] = await db
    .select()
    .from(channel)
    .where(
      and(
        eq(channel.kind, kind),
        eq(channel.externalId, externalId),
        isNotNull(channel.tokenEncrypted),
      ),
    );
  return row ?? null;
}

// Runs after the answer to Meta: Meta gives up after 5 seconds, and the message shows already.
async function finish(db: Db, account: ChannelRow, received: ReceivedMessage) {
  try {
    const row = await updateProfile(db, account, received);
    await announceChannelQuestion(db, { ...received, row });
  } catch (error) {
    console.error(`After #${received.row.number} came in`, error);
  }
}

/**
 * One address for every channel. Events for accounts that nobody connected are dropped with a 200,
 * else Meta sends them again. A database error gives a 500, so Meta does send them again.
 */
export async function handleMetaWebhook(request: Request, db: Db = defaultDb) {
  if (!metaReady) return new Response("Meta is not set up.", { status: 503 });
  const body = await readLimited(request);
  if (!body) return new Response("Too big.", { status: 413 });
  if (!signatureFits(request.headers.get("x-hub-signature-256"), body))
    return new Response("Bad signature.", { status: 401 });
  let json: unknown;
  try {
    json = JSON.parse(body.toString("utf8"), storable);
  } catch {
    return new Response("Not JSON.", { status: 400 });
  }
  const parsed = webhookSchema.safeParse(json);
  if (!parsed.success) return Response.json({ ignored: true });
  const { object, entry } = parsed.data;
  if (object === "whatsapp_business_account")
    for (const { changes } of entry)
      for (const { field, value } of changes ?? [])
        if (field === "messages") await fileWhatsAppChange(db, value);
  const kind = PAGE_KINDS[object];
  if (kind)
    for (const { id, messaging } of entry)
      await filePageEvents(db, kind, id, messaging ?? []);
  return Response.json({ received: true });
}

async function filePageEvents(
  db: Db,
  kind: ChannelKind,
  id: string,
  events: unknown[],
) {
  const account = await connectedChannel(db, kind, id);
  if (!account) return;
  for (const event of events) {
    const read = readPageEvent(event);
    if (read?.type === "unsend")
      await unsendChannelMessage(db, account, read.externalId);
    if (read?.type !== "message") continue;
    const received = await receiveChannelMessage(db, account, read.message);
    if (received) void finish(db, account, received);
  }
}

async function fileWhatsAppChange(db: Db, value: unknown) {
  const read = readWhatsAppValue(value);
  if (!read) return;
  const account = await connectedChannel(db, "whatsapp", read.phoneNumberId);
  if (!account) return;
  for (const event of read.events) {
    switch (event.type) {
      case "message": {
        const received = await receiveChannelMessage(
          db,
          account,
          event.message,
        );
        if (received) void finish(db, account, received);
        break;
      }
      case "unsend":
        await unsendChannelMessage(db, account, event.externalId);
        break;
      case "newId":
        await changeCustomerRef(db, account, event.from, event.to);
        break;
      case "failed":
        console.error("WhatsApp did not deliver", event.code, event.title);
        void reportFailure(db, account, event.externalId, event.code);
    }
  }
}

// WhatsApp may report the failure before the answer is saved, so this looks a few times.
async function reportFailure(
  db: Db,
  account: ChannelRow,
  externalId: string,
  code: number,
) {
  try {
    for (let attempt = 0; attempt < 6; attempt++) {
      if (await markUndelivered(db, account, externalId, undeliveredText(code)))
        return;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  } catch (error) {
    console.error("A WhatsApp failure was not saved", error);
  }
}
