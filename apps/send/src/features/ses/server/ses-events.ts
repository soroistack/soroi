import type { EventType } from "~/features/emails/email-status";
import type { EmailRow, EventDetail } from "~/features/emails/server/schema";
import type { Db, DbOrTx } from "~/platform/db";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod/v4";
import { addressKey, recipientsOf } from "~/features/emails/server/address";
import { recordEvent } from "~/features/emails/server/events";
import { email } from "~/features/emails/server/schema";
import { pauseIfRisky } from "~/features/limits/server/pause";
import { suppressAddress } from "~/features/suppressions/server/service";

const person = z.object({
  emailAddress: z.string(),
  status: z.string().optional(),
  diagnosticCode: z.string().optional(),
});
const timestamp = z.iso.datetime({ offset: true });

// The parts of an SES event that Send reads.
// https://docs.aws.amazon.com/ses/latest/dg/event-publishing-retrieving-sns-contents.html
export const sesEventSchema = z.object({
  eventType: z.string(),
  mail: z.object({
    messageId: z.string().min(1),
    timestamp,
    tags: z.record(z.string(), z.array(z.string())).optional(),
  }),
  bounce: z
    .object({
      bounceType: z.string(),
      bounceSubType: z.string().optional(),
      bouncedRecipients: z.array(person),
      timestamp,
    })
    .optional(),
  complaint: z
    .object({
      complainedRecipients: z.array(person),
      complaintFeedbackType: z.string().nullish(),
      timestamp,
    })
    .optional(),
  delivery: z
    .object({
      recipients: z.array(z.string()),
      smtpResponse: z.string().optional(),
      timestamp,
    })
    .optional(),
  deliveryDelay: z
    .object({
      delayType: z.string().optional(),
      delayedRecipients: z.array(person),
      timestamp,
    })
    .optional(),
  reject: z.object({ reason: z.string().optional() }).optional(),
});

export type SesEvent = z.infer<typeof sesEventSchema>;

type Happening = {
  type: EventType;
  recipient: string;
  detail: EventDetail;
  at: Date;
};

function happenings(event: SesEvent): Happening[] {
  if (event.eventType === "Bounce" && event.bounce) {
    const { bounce } = event;
    return bounce.bouncedRecipients.map((item) => ({
      type: "bounced",
      recipient: item.emailAddress,
      detail: {
        kind: bounce.bounceType,
        reason: bounce.bounceSubType,
        message: item.diagnosticCode,
      },
      at: new Date(bounce.timestamp),
    }));
  }
  if (event.eventType === "Complaint" && event.complaint) {
    const { complaint } = event;
    return complaint.complainedRecipients.map((item) => ({
      type: "complained",
      recipient: item.emailAddress,
      detail: { reason: complaint.complaintFeedbackType ?? undefined },
      at: new Date(complaint.timestamp),
    }));
  }
  if (event.eventType === "Delivery" && event.delivery) {
    const { delivery } = event;
    return delivery.recipients.map((recipient) => ({
      type: "delivered",
      recipient,
      detail: { message: delivery.smtpResponse },
      at: new Date(delivery.timestamp),
    }));
  }
  if (event.eventType === "DeliveryDelay" && event.deliveryDelay) {
    const { deliveryDelay } = event;
    return deliveryDelay.delayedRecipients.map((item) => ({
      type: "delivery_delayed",
      recipient: item.emailAddress,
      detail: {
        reason: deliveryDelay.delayType,
        message: item.diagnosticCode,
      },
      at: new Date(deliveryDelay.timestamp),
    }));
  }
  if (event.eventType === "Reject") {
    return [
      {
        type: "failed",
        recipient: "",
        detail: { reason: "Rejected", message: event.reject?.reason },
        at: new Date(event.mail.timestamp),
      },
    ];
  }
  return [];
}

// Finds the e-mail by the id SES gave it. An event can be faster than our own write of that
// id, so an e-mail without an id is found by the tag we sent along.
async function findEmail(db: DbOrTx, event: SesEvent) {
  const [byMessage] = await db
    .select()
    .from(email)
    .where(eq(email.sesMessageId, event.mail.messageId));
  if (byMessage) return byMessage;
  const tag = z.uuid().safeParse(event.mail.tags?.soroi_email?.[0]);
  if (!tag.success) return null;
  const [byTag] = await db
    .select()
    .from(email)
    .where(and(eq(email.id, tag.data), isNull(email.sesMessageId)));
  return byTag ?? null;
}

export type EventOutcome = "recorded" | "repeated" | "unknown" | "ignored";

async function applyOne(db: Db, row: EmailRow, item: Happening) {
  return db.transaction(async (tx) => {
    const isNew = await recordEvent(tx, row.id, item);
    if (!isNew) return false;
    const suppress =
      item.type === "complained" ||
      (item.type === "bounced" && item.detail.kind === "Permanent");
    if (suppress) {
      await suppressAddress(tx, {
        workspaceId: row.workspaceId,
        address: item.recipient,
        reason: item.type === "complained" ? "complained" : "bounced",
        emailId: row.id,
      });
      await pauseIfRisky(tx, row.workspaceId, row.fromDomain);
    }
    return true;
  });
}

/**
 * Counts one SES event. It must be about an e-mail that Send sent, and about a person that
 * e-mail went to. The caller has checked where the event comes from.
 */
export async function applySesEvent(
  db: Db,
  event: SesEvent,
): Promise<EventOutcome> {
  const items = happenings(event);
  if (!items.length) return "ignored";
  const row = await findEmail(db, event);
  if (!row) return "unknown";
  const recipients = new Set(recipientsOf(row).map(addressKey));
  let outcome: EventOutcome = "ignored";
  for (const item of items) {
    const recipient = item.recipient ? addressKey(item.recipient) : "";
    if (recipient && !recipients.has(recipient)) continue;
    const isNew = await applyOne(db, row, { ...item, recipient });
    if (isNew) outcome = "recorded";
    else if (outcome === "ignored") outcome = "repeated";
  }
  return outcome;
}
