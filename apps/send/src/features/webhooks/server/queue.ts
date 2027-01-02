import type { EmailEventRow, EmailRow } from "~/features/emails/server/schema";
import type { WebhookEvent } from "~/features/webhooks/webhook-events";
import type { DbOrTx } from "~/platform/db";
import { and, arrayContains, eq } from "drizzle-orm";
import { webhook, webhookDelivery } from "~/features/webhooks/server/schema";
import { env } from "~/platform/env";

// The shape of Resend's webhooks, plus the recipient the event is about.
// https://resend.com/docs/webhooks/event-types
export function webhookPayload(row: EmailRow, event: EmailEventRow) {
  const { kind, reason, message } = event.detail;
  return {
    type: `email.${event.type}`,
    created_at: event.happenedAt.toISOString(),
    data: {
      email_id: row.id,
      created_at: row.createdAt.toISOString(),
      message_id: row.sesMessageId
        ? `<${row.sesMessageId}@${env.SES_REGION}.amazonses.com>`
        : null,
      from: row.fromHeader,
      to: row.to,
      subject: row.subject,
      tags: Object.fromEntries(row.tags.map((tag) => [tag.name, tag.value])),
      ...(event.recipient ? { recipient: event.recipient } : {}),
      ...(event.type === "bounced"
        ? { bounce: { type: kind, subType: reason, message } }
        : {}),
      ...(event.type === "failed" ? { failed: { reason: message } } : {}),
    },
  };
}

/** Adds the event to the outbox of every webhook that asked for it. */
export async function queuePayload(
  tx: DbOrTx,
  workspaceId: string,
  event: WebhookEvent,
  payload: { type: string } & Record<string, unknown>,
) {
  const hooks = await tx
    .select({ id: webhook.id })
    .from(webhook)
    .where(
      and(
        eq(webhook.workspaceId, workspaceId),
        arrayContains(webhook.events, [event]),
      ),
    );
  if (!hooks.length) return;
  await tx.insert(webhookDelivery).values(
    hooks.map((hook) => ({
      webhookId: hook.id,
      eventType: payload.type,
      payload,
    })),
  );
}

export function queueWebhooks(tx: DbOrTx, row: EmailRow, event: EmailEventRow) {
  return queuePayload(
    tx,
    row.workspaceId,
    event.type,
    webhookPayload(row, event),
  );
}
