import type { EmailStatus, EventType } from "~/features/emails/email-status";
import type { EventDetail } from "~/features/emails/server/schema";
import type { DbOrTx } from "~/platform/db";
import { eq, sql } from "drizzle-orm";
import { EVENT_RANK } from "~/features/emails/email-status";
import { email, emailEvent } from "~/features/emails/server/schema";
import { queueWebhooks } from "~/features/webhooks/server/queue";

function rankOf(status: EmailStatus) {
  return status in EVENT_RANK ? EVENT_RANK[status as EventType] : 0;
}

/**
 * Adds one event to an e-mail, moves its status and queues the webhooks. Run it in a
 * transaction. Returns false when the event was there already. A bounce for good replaces an
 * earlier soft one, so the address still lands on the suppression list.
 */
export async function recordEvent(
  tx: DbOrTx,
  emailId: string,
  event: {
    type: EventType;
    recipient: string;
    detail: EventDetail;
    at: Date;
  },
) {
  const [row] = await tx
    .select()
    .from(email)
    .where(eq(email.id, emailId))
    .for("update");
  if (!row) return false;
  const [added] = await tx
    .insert(emailEvent)
    .values({
      emailId,
      workspaceId: row.workspaceId,
      type: event.type,
      recipient: event.recipient,
      detail: event.detail,
      happenedAt: event.at,
    })
    .onConflictDoUpdate({
      target: [emailEvent.emailId, emailEvent.type, emailEvent.recipient],
      set: { detail: event.detail, happenedAt: event.at },
      setWhere: sql`${event.detail.kind === "Permanent"} and ${emailEvent.detail}->>'kind' <> 'Permanent'`,
    })
    .returning();
  if (!added) return false;
  if (EVENT_RANK[event.type] > rankOf(row.status)) {
    await tx
      .update(email)
      .set({ status: event.type })
      .where(eq(email.id, emailId));
  }
  await queueWebhooks(tx, row, added);
  return true;
}
