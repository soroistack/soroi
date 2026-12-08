import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import { entry } from "~/features/entries/server/schema";
import {
  changesSince,
  listEntries,
  selectEntries,
} from "~/features/entries/server/service";
import { periodBounds } from "~/features/locks/server/service";
import { memberRole } from "~/features/members/server/members";
import { notifyQuestion } from "~/features/push/server/service";
import {
  question,
  questionMessage,
  questionRead,
} from "~/features/questions/server/schema";

export type QuestionStatus = "open" | "resolved";

const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Question not found." });

function requireAdmin(actor: Actor) {
  if (!actor.isAdmin) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only owners and admins can ask about hours.",
    });
  }
}

// Admins see every question of the workspace. A member sees the questions about their own hours.
function visibleTo(actor: Actor) {
  return and(
    eq(question.workspaceId, actor.workspaceId),
    actor.isAdmin ? undefined : eq(question.personId, actor.userId),
  );
}

// A notice: someone else did something in a question you take part in, after you last opened it.
// Drizzle drops table names in single-table selects, so the subqueries name "question" and their own tables in full.
const unreadSql = (userId: string) =>
  sql<boolean>`"question"."activity_by" <> ${userId} and ("question"."person_id" = ${userId} or "question"."asked_by" = ${userId}) and "question"."activity_at" > coalesce((select qr.read_at from time.question_read qr where qr.question_id = "question"."id" and qr.user_id = ${userId}), '-infinity'::timestamptz)`;

async function markRead(db: DbOrTx, questionId: string, userId: string) {
  await db
    .insert(questionRead)
    .values({ questionId, userId })
    .onConflictDoUpdate({
      target: [questionRead.questionId, questionRead.userId],
      set: { readAt: sql`now()` },
    });
}

export async function askQuestion(
  db: DbOrTx,
  actor: Actor,
  input: {
    body: string;
    entryId?: string;
    personId?: string;
    from?: string;
    to?: string;
  },
) {
  requireAdmin(actor);
  const body = input.body.trim();
  if (!body) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Write a question." });
  }
  let personId: string;
  let period: { startsAt: Date; endsAt: Date } | null = null;
  if (input.entryId) {
    const [row] = await db
      .select({ userId: entry.userId })
      .from(entry)
      .where(
        and(
          eq(entry.id, input.entryId),
          eq(entry.workspaceId, actor.workspaceId),
        ),
      );
    if (!row) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Entry not found." });
    }
    personId = row.userId;
  } else {
    if (!input.personId || !input.from || !input.to) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Pick an entry, or a person and a period.",
      });
    }
    if (!(await memberRole(db, actor.workspaceId, input.personId))) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Person not found." });
    }
    personId = input.personId;
    period = periodBounds(input.from, input.to, actor.timeZone);
  }
  const id = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(question)
      .values({
        workspaceId: actor.workspaceId,
        askedBy: actor.userId,
        personId,
        entryId: input.entryId ?? null,
        startDate: period ? input.from! : null,
        endDate: period ? input.to! : null,
        startsAt: period?.startsAt ?? null,
        endsAt: period?.endsAt ?? null,
        activityBy: actor.userId,
      })
      .returning({ id: question.id });
    await tx
      .insert(questionMessage)
      .values({ questionId: row!.id, authorId: actor.userId, body });
    await markRead(tx, row!.id, actor.userId);
    return row!.id;
  });
  notifyQuestion(db, actor, id, body);
  return { id };
}

export async function listQuestions(
  db: DbOrTx,
  actor: Actor,
  input: { status?: QuestionStatus | "all"; personId?: string } = {},
) {
  const status = input.status ?? "open";
  const rows = await db
    .select({
      id: question.id,
      askedBy: question.askedBy,
      personId: question.personId,
      entryId: question.entryId,
      startDate: question.startDate,
      endDate: question.endDate,
      status: question.status,
      createdAt: question.createdAt,
      activityAt: question.activityAt,
      unread: unreadSql(actor.userId),
      firstMessage: sql<string>`(select qm.body from time.question_message qm where qm.question_id = "question"."id" order by qm.created_at asc limit 1)`,
      messages: sql<number>`(select count(*)::int from time.question_message qm where qm.question_id = "question"."id")`,
      entryStartedAt: sql<
        string | null
      >`(select e.started_at from time.entry e where e.id = "question"."entry_id")`,
    })
    .from(question)
    .where(
      and(
        visibleTo(actor),
        status === "all" ? undefined : eq(question.status, status),
        input.personId ? eq(question.personId, input.personId) : undefined,
      ),
    )
    .orderBy(desc(question.activityAt))
    .limit(200);
  return rows;
}

export async function unreadCount(db: DbOrTx, actor: Actor) {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(question)
    .where(
      and(
        eq(question.workspaceId, actor.workspaceId),
        or(
          eq(question.personId, actor.userId),
          eq(question.askedBy, actor.userId),
        ),
        unreadSql(actor.userId),
      ),
    );
  return row?.count ?? 0;
}

async function requireQuestion(db: DbOrTx, actor: Actor, questionId: string) {
  const [row] = await db
    .select()
    .from(question)
    .where(and(eq(question.id, questionId), visibleTo(actor)));
  if (!row) throw notFound();
  return row;
}

// The thread: the question, its messages, the entries in question as they are now, and every change to
// them since it was asked. Opening it clears the notice.
export async function getQuestion(
  db: DbOrTx,
  actor: Actor,
  questionId: string,
) {
  const row = await requireQuestion(db, actor, questionId);
  const [messages, entries, changes] = await Promise.all([
    db
      .select({
        id: questionMessage.id,
        authorId: questionMessage.authorId,
        body: questionMessage.body,
        createdAt: questionMessage.createdAt,
      })
      .from(questionMessage)
      .where(eq(questionMessage.questionId, questionId))
      .orderBy(asc(questionMessage.createdAt)),
    row.entryId
      ? selectEntries(db).where(
          and(
            eq(entry.id, row.entryId),
            eq(entry.workspaceId, actor.workspaceId),
          ),
        )
      : listEntries(db, actor, {
          userId: row.personId,
          from: row.startsAt!,
          to: row.endsAt!,
        }),
    changesSince(db, actor, {
      ownerId: row.personId,
      since: row.createdAt,
      entryId: row.entryId,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
    }),
  ]);
  await markRead(db, questionId, actor.userId);
  return {
    question: {
      id: row.id,
      askedBy: row.askedBy,
      personId: row.personId,
      entryId: row.entryId,
      startDate: row.startDate,
      endDate: row.endDate,
      status: row.status,
      createdAt: row.createdAt,
      resolvedAt: row.resolvedAt,
      resolvedBy: row.resolvedBy,
    },
    messages,
    entries: [...entries].sort(
      (a, b) => a.startedAt.getTime() - b.startedAt.getTime(),
    ),
    changes,
  };
}

// The phone app sends its own message id, so a reply it sends again after a lost answer is saved once.
export async function replyToQuestion(
  db: DbOrTx,
  actor: Actor,
  questionId: string,
  body: string,
  messageId?: string,
) {
  const row = await requireQuestion(db, actor, questionId);
  const text = body.trim();
  if (!text) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Write an answer." });
  }
  const saved = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(questionMessage)
      .values({
        ...(messageId ? { id: messageId } : {}),
        questionId: row.id,
        authorId: actor.userId,
        body: text,
      })
      .onConflictDoNothing({ target: questionMessage.id })
      .returning({ id: questionMessage.id });
    if (!inserted.length) return false;
    await tx
      .update(question)
      .set({ activityAt: new Date(), activityBy: actor.userId })
      .where(eq(question.id, row.id));
    await markRead(tx, row.id, actor.userId);
    return true;
  });
  if (saved) notifyQuestion(db, actor, row.id, text);
  return { ok: true as const };
}

export async function setQuestionStatus(
  db: DbOrTx,
  actor: Actor,
  questionId: string,
  status: QuestionStatus,
) {
  requireAdmin(actor);
  const row = await requireQuestion(db, actor, questionId);
  if (row.status === status) return { ok: true as const };
  const now = new Date();
  await db
    .update(question)
    .set({
      status,
      resolvedAt: status === "resolved" ? now : null,
      resolvedBy: status === "resolved" ? actor.userId : null,
      activityAt: now,
      activityBy: actor.userId,
    })
    .where(eq(question.id, row.id));
  await markRead(db, row.id, actor.userId);
  return { ok: true as const };
}
