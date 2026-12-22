import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { and, eq, gte, isNotNull, sql } from "drizzle-orm";
import { email, emailEvent } from "~/features/emails/server/schema";
import { senderPause } from "~/features/limits/server/schema";
import { requireAdmin } from "~/platform/actor";

const WINDOW_DAYS = 30;

// AWS reviews an account at 5% bounces or 0.1% complaints. All workspaces share one account,
// so each one stops earlier. The counts keep a single bounce of a new sender from stopping it.
const MAX_BOUNCE_RATE = 0.04;
const MIN_BOUNCES = 10;
const MAX_COMPLAINT_RATE = 0.0008;
const MIN_COMPLAINTS = 3;

/** Counts one e-mail per recipient, so fifty dead addresses in one call are fifty bounces. */
export async function sendingHealth(db: DbOrTx, workspaceId: string) {
  const [pause] = await db
    .select()
    .from(senderPause)
    .where(eq(senderPause.workspaceId, workspaceId));
  const windowStart = new Date(Date.now() - WINDOW_DAYS * 86_400_000);
  const since =
    pause && pause.countFrom > windowStart ? pause.countFrom : windowStart;
  const [sent] = await db
    .select({
      count: sql<number>`coalesce(sum(cardinality(${email.to}) + cardinality(${email.cc}) + cardinality(${email.bcc})), 0)::int`,
    })
    .from(email)
    .where(
      and(
        eq(email.workspaceId, workspaceId),
        isNotNull(email.sentAt),
        gte(email.sentAt, since),
      ),
    );
  const [bad] = await db
    .select({
      bounced: sql<number>`count(*) filter (where ${emailEvent.type} = 'bounced' and ${emailEvent.detail}->>'kind' = 'Permanent')::int`,
      complained: sql<number>`count(*) filter (where ${emailEvent.type} = 'complained')::int`,
    })
    .from(emailEvent)
    .innerJoin(email, eq(email.id, emailEvent.emailId))
    .where(
      and(eq(emailEvent.workspaceId, workspaceId), gte(email.sentAt, since)),
    );
  return {
    sent: sent!.count,
    bounced: bad!.bounced,
    complained: bad!.complained,
    pausedAt: pause?.pausedAt ?? null,
    pauseReason: pause?.pausedAt ? pause.reason : null,
  };
}

export async function isPaused(db: DbOrTx, workspaceId: string) {
  const [row] = await db
    .select({ pausedAt: senderPause.pausedAt })
    .from(senderPause)
    .where(eq(senderPause.workspaceId, workspaceId));
  return Boolean(row?.pausedAt);
}

/** Pauses the workspace when too many of its e-mails bounce or are reported. */
export async function pauseIfRisky(tx: DbOrTx, workspaceId: string) {
  const health = await sendingHealth(tx, workspaceId);
  if (health.pausedAt || !health.sent) return;
  const bounceRate = health.bounced / health.sent;
  const complaintRate = health.complained / health.sent;
  const reason =
    health.bounced >= MIN_BOUNCES && bounceRate >= MAX_BOUNCE_RATE
      ? `${health.bounced} of ${health.sent} e-mails bounced.`
      : health.complained >= MIN_COMPLAINTS &&
          complaintRate >= MAX_COMPLAINT_RATE
        ? `${health.complained} of ${health.sent} e-mails were reported as spam.`
        : null;
  if (!reason) return;
  const pausedAt = new Date();
  await tx
    .insert(senderPause)
    .values({ workspaceId, pausedAt, reason, countFrom: new Date(0) })
    .onConflictDoUpdate({
      target: senderPause.workspaceId,
      set: { pausedAt, reason },
    });
}

export async function resumeSending(db: DbOrTx, actor: Actor) {
  requireAdmin(actor);
  await db
    .update(senderPause)
    .set({ pausedAt: null, countFrom: new Date() })
    .where(eq(senderPause.workspaceId, actor.workspaceId));
}
