import { createHmac, timingSafeEqual } from "node:crypto";
import type { RecipientStatus } from "~/features/campaigns/campaign-status";
import type { Db } from "~/platform/db";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod/v4";
import { blockAddress } from "~/features/blocks/server/service";
import { recipient } from "~/features/campaigns/server/schema";
import { cancelMail } from "~/features/sending/server/stop-mail";
import { decrypt } from "~/features/settings/server/encryption";
import { findSender } from "~/features/settings/server/service";
import { db as defaultDb } from "~/platform/db";
import { readBody } from "~/platform/read-body";

const MAX_BYTES = 200_000;
const MAX_AGE_SECONDS = 300;

const eventSchema = z.object({
  type: z.string(),
  data: z.object({
    recipient: z.string().optional(),
    tags: z.record(z.string(), z.string()).default({}),
    bounce: z
      .object({ type: z.string().optional(), message: z.string().optional() })
      .optional(),
    failed: z.object({ reason: z.string().optional() }).optional(),
  }),
});

/** Checks the signature of Standard Webhooks: base64 HMAC-SHA256 of "id.timestamp.body". */
function isSigned(headers: Headers, body: string, secret: string) {
  const timestamp = headers.get("webhook-timestamp") ?? "";
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > MAX_AGE_SECONDS)
    return false;
  const expected = createHmac(
    "sha256",
    Buffer.from(secret.replace(/^whsec_/, ""), "base64"),
  )
    .update(`${headers.get("webhook-id")}.${timestamp}.${body}`)
    .digest();
  const given = Buffer.from(
    (headers.get("webhook-signature") ?? "").replace(/^v1,/, ""),
    "base64",
  );
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// Events come in any order. A later "delivered" never hides a bounce or a spam report.
const BEFORE: Partial<Record<RecipientStatus, RecipientStatus[]>> = {
  failed: ["posting", "accepted", "canceling"],
  skipped: ["posting", "accepted", "canceling"],
  delivered: ["posting", "accepted", "canceling", "failed"],
  bounced: ["posting", "accepted", "canceling", "failed", "delivered"],
  complained: [
    "posting",
    "accepted",
    "canceling",
    "failed",
    "delivered",
    "bounced",
  ],
};

/**
 * Counts one event of Soroi Send. A hard bounce or a spam report blocks the address, also when
 * it was about another e-mail of the workspace, like a receipt.
 */
export async function applySendEvent(
  db: Db,
  workspaceId: string,
  event: z.infer<typeof eventSchema>,
) {
  const { data } = event;
  const setStatus = async (status: RecipientStatus, reason: string) => {
    const id = z.uuid().safeParse(data.tags.recipient);
    if (!id.success) return;
    await db
      .update(recipient)
      .set({ status, reason, leaseUntil: null })
      .where(
        and(
          eq(recipient.id, id.data),
          eq(recipient.workspaceId, workspaceId),
          inArray(recipient.status, BEFORE[status]!),
        ),
      );
  };
  const blockRecipient = async (reason: "bounced" | "complained") => {
    if (!data.recipient) return;
    const address = data.recipient.toLowerCase();
    const stopped = await db.transaction((tx) =>
      blockAddress(tx, workspaceId, address, reason),
    );
    await cancelMail(db, stopped);
  };
  switch (event.type) {
    case "email.delivered":
      return setStatus("delivered", "");
    case "email.bounced":
      await setStatus("bounced", data.bounce?.message ?? "");
      if (data.bounce?.type === "Permanent") await blockRecipient("bounced");
      return;
    case "email.complained":
      await setStatus("complained", "");
      return blockRecipient("complained");
    case "email.suppressed":
      return setStatus("skipped", "Blocked in Soroi Send");
    case "email.failed":
      return setStatus("failed", data.failed?.reason ?? "");
  }
}

/** POST /api/send/events/<workspace id>, the webhook of Soroi Send. */
export async function handleSendEvent(
  request: Request,
  workspaceId: string,
  db: Db = defaultDb,
) {
  const refuse = (status: number) => new Response(null, { status });
  if (!z.uuid().safeParse(workspaceId).success) return refuse(404);
  const body = await readBody(request, MAX_BYTES);
  if (body === null) return refuse(413);
  const sender = await findSender(db, workspaceId);
  if (!sender?.webhookSecret) return refuse(404);
  if (!isSigned(request.headers, body, decrypt(sender.webhookSecret)))
    return refuse(401);
  const event = eventSchema.safeParse(JSON.parse(body));
  if (event.success) await applySendEvent(db, workspaceId, event.data);
  return Response.json({ ok: true });
}
