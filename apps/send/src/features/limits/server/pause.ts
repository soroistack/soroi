import type { SQL } from "drizzle-orm";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { and, asc, eq, gte, isNotNull, sql } from "drizzle-orm";
import { email, emailEvent } from "~/features/emails/server/schema";
import { senderPause } from "~/features/limits/server/schema";
import { requireAdmin } from "~/platform/actor";

const WINDOW_DAYS = 30;

// AWS reviews an account at 5% bounces or 0.1% complaints. All domains share one account,
// so each one stops earlier. The counts keep a single bounce of a new sender from stopping it.
const MAX_BOUNCE_RATE = 0.04;
const MIN_BOUNCES = 10;
const MAX_COMPLAINT_RATE = 0.0008;
const MIN_COMPLAINTS = 3;

const windowStart = () => new Date(Date.now() - WINDOW_DAYS * 86_400_000);

const pauseOf = (workspaceId: string, domain: string) =>
  and(eq(senderPause.workspaceId, workspaceId), eq(senderPause.domain, domain));

/** Counts one e-mail per recipient, so fifty dead addresses in one call are fifty bounces. */
async function countSent(db: DbOrTx, emails: SQL | undefined, since: Date) {
  const [sent] = await db
    .select({
      count: sql<number>`coalesce(sum(cardinality(${email.to}) + cardinality(${email.cc}) + cardinality(${email.bcc})), 0)::int`,
    })
    .from(email)
    .where(and(emails, isNotNull(email.sentAt), gte(email.sentAt, since)));
  const [bad] = await db
    .select({
      bounced: sql<number>`count(*) filter (where ${emailEvent.type} = 'bounced' and ${emailEvent.detail}->>'kind' = 'Permanent')::int`,
      complained: sql<number>`count(*) filter (where ${emailEvent.type} = 'complained')::int`,
    })
    .from(emailEvent)
    .innerJoin(email, eq(email.id, emailEvent.emailId))
    .where(and(emails, gte(email.sentAt, since)));
  return {
    sent: sent!.count,
    bounced: bad!.bounced,
    complained: bad!.complained,
  };
}

export async function sendingHealth(db: DbOrTx, workspaceId: string) {
  const counts = await countSent(
    db,
    eq(email.workspaceId, workspaceId),
    windowStart(),
  );
  const paused = await db
    .select({ domain: senderPause.domain, reason: senderPause.reason })
    .from(senderPause)
    .where(
      and(
        eq(senderPause.workspaceId, workspaceId),
        isNotNull(senderPause.pausedAt),
      ),
    )
    .orderBy(asc(senderPause.domain));
  return { ...counts, paused };
}

export async function isPaused(
  db: DbOrTx,
  workspaceId: string,
  domain: string,
) {
  const [row] = await db
    .select({ pausedAt: senderPause.pausedAt })
    .from(senderPause)
    .where(pauseOf(workspaceId, domain));
  return Boolean(row?.pausedAt);
}

/** Pauses the domain when too many of its e-mails bounce or are reported. */
export async function pauseIfRisky(
  tx: DbOrTx,
  workspaceId: string,
  domain: string,
) {
  const [pause] = await tx
    .select()
    .from(senderPause)
    .where(pauseOf(workspaceId, domain));
  if (pause?.pausedAt) return;
  const start = windowStart();
  const { sent, bounced, complained } = await countSent(
    tx,
    and(eq(email.workspaceId, workspaceId), eq(email.fromDomain, domain)),
    pause && pause.countFrom > start ? pause.countFrom : start,
  );
  if (!sent) return;
  const reason =
    bounced >= MIN_BOUNCES && bounced / sent >= MAX_BOUNCE_RATE
      ? `${bounced} of ${sent} e-mails bounced.`
      : complained >= MIN_COMPLAINTS && complained / sent >= MAX_COMPLAINT_RATE
        ? `${complained} of ${sent} e-mails were reported as spam.`
        : null;
  if (!reason) return;
  const pausedAt = new Date();
  await tx
    .insert(senderPause)
    .values({ workspaceId, domain, pausedAt, reason, countFrom: new Date(0) })
    .onConflictDoUpdate({
      target: [senderPause.workspaceId, senderPause.domain],
      set: { pausedAt, reason },
    });
}

export async function resumeSending(db: DbOrTx, actor: Actor, domain: string) {
  requireAdmin(actor);
  await db
    .update(senderPause)
    .set({ pausedAt: null, countFrom: new Date() })
    .where(pauseOf(actor.workspaceId, domain));
}
