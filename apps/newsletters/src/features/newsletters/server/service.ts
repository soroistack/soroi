import type { ResultGroup } from "~/features/newsletters/newsletter-status";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { block } from "~/features/blocks/server/schema";
import { normalizeAddress } from "~/features/contacts/address";
import { countAudience } from "~/features/contacts/server/audience";
import { RESULT_GROUPS } from "~/features/newsletters/newsletter-status";
import { sendProblem } from "~/features/newsletters/problems";
import { newsletterMail } from "~/features/newsletters/server/mail";
import {
  changeTexts,
  prepareMail,
} from "~/features/newsletters/server/mail-html";
import { newsletter, recipient } from "~/features/newsletters/server/schema";
import {
  findSender,
  getSettings,
  sendClientOf,
} from "~/features/settings/server/service";

const LIST_LIMIT = 200;
const PEOPLE_LIMIT = 200;

const refuse = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

const noSuchNewsletter = () =>
  new TRPCError({ code: "NOT_FOUND", message: "No such newsletter." });

const changedMeanwhile = () =>
  new TRPCError({
    code: "CONFLICT",
    message: "The mail has changed since you read it. Read it again first.",
  });

const countIn = (group: ResultGroup) =>
  sql<number>`count(*) filter (where ${inArray(recipient.status, [...RESULT_GROUPS[group].statuses])})::int`;

const counts = {
  total: sql<number>`count(*)::int`,
  delivered: countIn("delivered"),
  underway: countIn("underway"),
  bounced: countIn("bounced"),
  unsent: countIn("unsent"),
  complained: countIn("complained"),
  unsubscribed: sql<number>`count(${recipient.unsubscribedAt})::int`,
};

export async function listNewsletters(db: DbOrTx, actor: Actor) {
  const rows = await db
    .select({
      id: newsletter.id,
      subject: newsletter.subject,
      status: newsletter.status,
      scheduledAt: newsletter.scheduledAt,
      startedAt: newsletter.startedAt,
      updatedAt: newsletter.updatedAt,
    })
    .from(newsletter)
    .where(eq(newsletter.workspaceId, actor.workspaceId))
    .orderBy(desc(newsletter.updatedAt))
    .limit(LIST_LIMIT);
  const results = await db
    .select({ id: recipient.newsletterId, ...counts })
    .from(recipient)
    .where(eq(recipient.workspaceId, actor.workspaceId))
    .groupBy(recipient.newsletterId);
  return rows.map((row) => ({
    ...row,
    results: results.find((item) => item.id === row.id) ?? null,
  }));
}

export type NewsletterItem = Awaited<
  ReturnType<typeof listNewsletters>
>[number];

async function findNewsletter(db: DbOrTx, actor: Actor, id: string) {
  const [row] = await db
    .select()
    .from(newsletter)
    .where(
      and(eq(newsletter.id, id), eq(newsletter.workspaceId, actor.workspaceId)),
    );
  if (!row) throw noSuchNewsletter();
  return row;
}

export async function getNewsletter(db: DbOrTx, actor: Actor, id: string) {
  const row = await findNewsletter(db, actor, id);
  const [results] = await db
    .select(counts)
    .from(recipient)
    .where(eq(recipient.newsletterId, row.id));
  return {
    id: row.id,
    subject: row.subject,
    previewText: row.previewText,
    html: row.html,
    revision: row.revision,
    tags: row.tags,
    status: row.status,
    scheduledAt: row.scheduledAt,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    holdUntil:
      row.holdUntil && row.holdUntil > new Date() ? row.holdUntil : null,
    note: row.note,
    results: results!,
  };
}

export type NewsletterView = Awaited<ReturnType<typeof getNewsletter>>;

export async function createNewsletter(
  db: DbOrTx,
  actor: Actor,
  input: {
    subject: string;
    previewText: string;
    html: string;
    tags: string[];
  },
) {
  const [row] = await db
    .insert(newsletter)
    .values({
      ...input,
      html: prepareMail(input.html),
      workspaceId: actor.workspaceId,
      createdBy: actor.userId,
    })
    .returning({ id: newsletter.id, revision: newsletter.revision });
  return row!;
}

export async function changeDraft(
  db: Db,
  actor: Actor,
  id: string,
  revision: number,
  change: {
    subject?: string;
    previewText?: string;
    tags?: string[];
    html?: string;
    texts?: Record<string, string>;
  },
) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(newsletter)
      .where(
        and(
          eq(newsletter.id, id),
          eq(newsletter.workspaceId, actor.workspaceId),
        ),
      )
      .for("update");
    if (!row) throw noSuchNewsletter();
    if (row.status !== "draft") throw refuse("Only a draft can be changed.");
    if (row.revision !== revision) throw changedMeanwhile();
    const { html, texts, ...fields } = change;
    const [changed] = await tx
      .update(newsletter)
      .set({
        ...fields,
        ...(html ? { html: prepareMail(html) } : {}),
        ...(texts ? { html: changeTexts(row.html, texts) } : {}),
        revision: row.revision + 1,
        updatedAt: new Date(),
      })
      .where(eq(newsletter.id, row.id))
      .returning({
        html: newsletter.html,
        revision: newsletter.revision,
        tags: newsletter.tags,
      });
    return changed!;
  });
}

export async function removeDraft(db: DbOrTx, actor: Actor, id: string) {
  const [row] = await db
    .delete(newsletter)
    .where(
      and(
        eq(newsletter.id, id),
        eq(newsletter.workspaceId, actor.workspaceId),
        eq(newsletter.status, "draft"),
      ),
    )
    .returning({ id: newsletter.id });
  if (!row) throw refuse("Only a draft can be deleted.");
}

export async function scheduleNewsletter(
  db: DbOrTx,
  actor: Actor,
  input: { id: string; revision: number; tags: string[]; at: Date | null },
) {
  const { revision, tags, at } = input;
  const row = await findNewsletter(db, actor, input.id);
  const problem = sendProblem(row.subject, await getSettings(db, actor));
  if (problem) throw refuse(problem);
  if (at && at.getTime() < Date.now()) throw refuse("That time has passed.");
  const { mailable } = await countAudience(db, actor.workspaceId, tags);
  if (!mailable) throw refuse("Nobody in this group gets mail.");
  const [changed] = await db
    .update(newsletter)
    .set({
      status: "scheduled",
      tags,
      scheduledAt: at ?? new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(newsletter.id, row.id),
        eq(newsletter.status, "draft"),
        eq(newsletter.revision, revision),
      ),
    )
    .returning({ id: newsletter.id });
  if (!changed) throw changedMeanwhile();
}

const MOVES = {
  unschedule: { from: "scheduled", to: "draft" },
  pause: { from: "sending", to: "paused" },
  resume: { from: "paused", to: "sending" },
} as const;
export type Move = keyof typeof MOVES;

export async function moveNewsletter(
  db: DbOrTx,
  actor: Actor,
  id: string,
  move: Move,
) {
  const { from, to } = MOVES[move];
  const [row] = await db
    .update(newsletter)
    .set({
      status: to,
      note: "",
      holdUntil: null,
      ...(to === "draft" ? { scheduledAt: null } : {}),
    })
    .where(
      and(
        eq(newsletter.id, id),
        eq(newsletter.workspaceId, actor.workspaceId),
        eq(newsletter.status, from),
      ),
    )
    .returning({ id: newsletter.id });
  if (!row) throw refuse("The newsletter has moved on. Reload the page.");
}

export async function sendTest(
  db: DbOrTx,
  actor: Actor,
  input: { id: string; to: string; ownAddress: string },
) {
  const row = await findNewsletter(db, actor, input.id);
  const sender = await findSender(db, actor.workspaceId);
  const client = sendClientOf(sender);
  const problem = sendProblem(row.subject, await getSettings(db, actor));
  if (!client || !sender || problem) throw refuse(problem ?? "");
  const to = normalizeAddress(input.to);
  if (!to) throw refuse("Give one e-mail address, like mari@example.com.");
  if (to !== input.ownAddress.toLowerCase()) {
    const [blocked] = await db
      .select({ id: block.id })
      .from(block)
      .where(
        and(eq(block.workspaceId, actor.workspaceId), eq(block.address, to)),
      );
    if (blocked) throw refuse(`${to} gets no mail from you any more.`);
  }
  const outcome = await client.post(newsletterMail(row, sender, to));
  if (outcome.kind !== "accepted")
    throw refuse(`Soroi Send says: ${outcome.message}`);
}

export async function listRecipients(
  db: DbOrTx,
  actor: Actor,
  input: { id: string; group?: ResultGroup | "unsubscribed"; query?: string },
) {
  const text = input.query?.trim().toLowerCase();
  return db
    .select({
      id: recipient.id,
      address: recipient.address,
      status: recipient.status,
      reason: recipient.reason,
      unsubscribedAt: recipient.unsubscribedAt,
    })
    .from(recipient)
    .where(
      and(
        eq(recipient.newsletterId, input.id),
        eq(recipient.workspaceId, actor.workspaceId),
        input.group === "unsubscribed"
          ? sql`${recipient.unsubscribedAt} is not null`
          : input.group
            ? inArray(recipient.status, [
                ...RESULT_GROUPS[input.group].statuses,
              ])
            : undefined,
        text ? sql`position(${text} in ${recipient.address}) > 0` : undefined,
      ),
    )
    .orderBy(
      desc(inArray(recipient.status, ["bounced", "complained", "failed"])),
      asc(recipient.address),
    )
    .limit(PEOPLE_LIMIT);
}

export type RecipientItem = Awaited<ReturnType<typeof listRecipients>>[number];
