import type { z } from "zod/v4";
import type { EventChange } from "~/features/issues/activity";
import type {
  createIssueInput,
  moveIssueInput,
  updateIssueInput,
} from "~/features/issues/issues";
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gt,
  ilike,
  inArray,
  isNull,
  min,
  or,
  sql,
} from "drizzle-orm";
import { issueFeedback } from "~/features/feedback/server/schema";
import { issueCommit } from "~/features/git/server/schema";
import {
  changesOf,
  eventWrites,
  MERGE_WINDOW_MS,
} from "~/features/issues/activity";
import {
  identifier,
  parseIdentifier,
  sortOrderBetween,
} from "~/features/issues/issues";
import {
  comment,
  issue,
  issueEvent,
  issueLabel,
} from "~/features/issues/server/schema";
import {
  label,
  team,
  workflowState,
} from "~/features/workspaces/server/schema";
import { workspaceMembers } from "~/features/workspaces/server/service";
import { db } from "~/platform/db";
import { badRequest, notFound } from "~/platform/trpc";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Done and canceled issues leave the board after two weeks. They stay reachable by id.
const CLOSED_DAYS_ON_BOARD = 14;

const cardColumns = {
  id: issue.id,
  number: issue.number,
  teamId: issue.teamId,
  teamKey: team.key,
  title: issue.title,
  stateId: issue.stateId,
  priority: issue.priority,
  assigneeId: issue.assigneeId,
  sortOrder: issue.sortOrder,
  createdAt: issue.createdAt,
  updatedAt: issue.updatedAt,
};

async function labelIdsOf(issueIds: string[]) {
  if (issueIds.length === 0) return new Map<string, string[]>();
  const rows = await db
    .select()
    .from(issueLabel)
    .where(inArray(issueLabel.issueId, issueIds));
  const map = new Map<string, string[]>();
  for (const row of rows) {
    map.set(row.issueId, [...(map.get(row.issueId) ?? []), row.labelId]);
  }
  return map;
}

export async function boardIssues(workspaceId: string) {
  const rows = await db
    .select({
      ...cardColumns,
      commentCount: sql<number>`(select count(*)::int from ${comment} where ${comment.issueId} = ${issue.id})`,
    })
    .from(issue)
    .innerJoin(team, eq(team.id, issue.teamId))
    .where(and(eq(issue.workspaceId, workspaceId), onBoard()))
    .orderBy(asc(issue.sortOrder));
  const labels = await labelIdsOf(rows.map((r) => r.id));
  return rows.map(({ teamKey, number, ...row }) => ({
    ...row,
    identifier: identifier(teamKey, number),
    labelIds: labels.get(row.id) ?? [],
  }));
}

export type BoardIssue = Awaited<ReturnType<typeof boardIssues>>[number];

function onBoard() {
  return or(
    isNull(issue.completedAt),
    gt(
      issue.completedAt,
      sql`now() - make_interval(days => ${CLOSED_DAYS_ON_BOARD})`,
    ),
  );
}

// Ids of board issues whose title or description holds every word. The board matches titles
// itself; this adds the descriptions, which the board does not load.
export async function boardTextMatches(workspaceId: string, text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean).slice(0, 10);
  if (words.length === 0) return [];
  const rows = await db
    .select({ id: issue.id })
    .from(issue)
    .where(
      and(eq(issue.workspaceId, workspaceId), onBoard(), ...words.map(hasText)),
    );
  return rows.map((r) => r.id);
}

export async function findIssues(
  workspaceId: string,
  filter: {
    teamId?: string;
    stateId?: string;
    // null finds unassigned issues.
    assigneeId?: string | null;
    text?: string;
    includeClosed: boolean;
    limit: number;
  },
) {
  const text = filter.text?.trim();
  const rows = await db
    .select(cardColumns)
    .from(issue)
    .innerJoin(team, eq(team.id, issue.teamId))
    .where(
      and(
        eq(issue.workspaceId, workspaceId),
        filter.teamId ? eq(issue.teamId, filter.teamId) : undefined,
        filter.stateId ? eq(issue.stateId, filter.stateId) : undefined,
        filter.assigneeId === null
          ? isNull(issue.assigneeId)
          : filter.assigneeId
            ? eq(issue.assigneeId, filter.assigneeId)
            : undefined,
        text ? hasText(text) : undefined,
        filter.includeClosed || filter.stateId
          ? undefined
          : isNull(issue.completedAt),
      ),
    )
    .orderBy(desc(issue.updatedAt))
    .limit(filter.limit);
  const labels = await labelIdsOf(rows.map((r) => r.id));
  return rows.map(({ teamKey, number, ...row }) => ({
    ...row,
    identifier: identifier(teamKey, number),
    labelIds: labels.get(row.id) ?? [],
  }));
}

const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

// The text is in the title, the description or the feedback of a user.
function hasText(text: string) {
  const pattern = `%${escapeLike(text)}%`;
  return or(
    ilike(issue.title, pattern),
    ilike(issue.description, pattern),
    exists(
      db
        .select({ id: issueFeedback.issueId })
        .from(issueFeedback)
        .where(
          and(
            eq(issueFeedback.issueId, issue.id),
            ilike(issueFeedback.message, pattern),
          ),
        ),
    ),
  );
}

export async function issueByRef(workspaceId: string, ref: string) {
  const parsed = parseIdentifier(ref);
  if (!parsed) throw notFound("No such issue");
  const [row] = await db
    .select({
      ...cardColumns,
      description: issue.description,
      creatorId: issue.creatorId,
      completedAt: issue.completedAt,
    })
    .from(issue)
    .innerJoin(team, eq(team.id, issue.teamId))
    .where(
      and(
        eq(issue.workspaceId, workspaceId),
        eq(team.key, parsed.key),
        eq(issue.number, parsed.number),
      ),
    );
  if (!row) throw notFound("No such issue");
  const [labels, comments, events, commits, [feedback]] = await Promise.all([
    labelIdsOf([row.id]),
    db
      .select()
      .from(comment)
      .where(eq(comment.issueId, row.id))
      .orderBy(asc(comment.createdAt)),
    db
      .select({
        id: issueEvent.id,
        actorId: issueEvent.actorId,
        kind: issueEvent.kind,
        from: issueEvent.from,
        to: issueEvent.to,
        createdAt: issueEvent.createdAt,
      })
      .from(issueEvent)
      .where(eq(issueEvent.issueId, row.id))
      .orderBy(asc(issueEvent.createdAt)),
    db
      .select({
        id: issueCommit.id,
        repo: issueCommit.repo,
        sha: issueCommit.sha,
        subject: issueCommit.subject,
        url: issueCommit.url,
        author: issueCommit.author,
        branches: issueCommit.branches,
        createdAt: issueCommit.createdAt,
      })
      .from(issueCommit)
      .where(eq(issueCommit.issueId, row.id))
      .orderBy(asc(issueCommit.createdAt)),
    db.select().from(issueFeedback).where(eq(issueFeedback.issueId, row.id)),
  ]);
  const { teamKey, number, ...rest } = row;
  return {
    ...rest,
    identifier: identifier(teamKey, number),
    labelIds: labels.get(row.id) ?? [],
    comments: comments.map((c) => ({
      id: c.id,
      authorId: c.authorId,
      body: c.body,
      createdAt: c.createdAt,
      edited: c.updatedAt.getTime() - c.createdAt.getTime() > 1000,
    })),
    events,
    commits,
    feedback: feedback ?? null,
  };
}

async function stateIn(workspaceId: string, stateId: string) {
  const [state] = await db
    .select()
    .from(workflowState)
    .where(
      and(
        eq(workflowState.id, stateId),
        eq(workflowState.workspaceId, workspaceId),
      ),
    );
  if (!state) throw badRequest("Unknown status");
  return state;
}

async function checkLabels(workspaceId: string, labelIds: string[]) {
  if (labelIds.length === 0) return;
  const [found] = await db
    .select({ n: count() })
    .from(label)
    .where(
      and(eq(label.workspaceId, workspaceId), inArray(label.id, labelIds)),
    );
  if ((found?.n ?? 0) !== new Set(labelIds).size)
    throw badRequest("Unknown label");
}

async function checkAssignee(
  workspaceId: string,
  assigneeId: string | null | undefined,
) {
  if (!assigneeId) return;
  const members = await workspaceMembers(workspaceId);
  if (!members.some((m) => m.id === assigneeId)) {
    throw badRequest("The assignee is not in this workspace");
  }
}

async function topOfColumn(tx: Tx, workspaceId: string, stateId: string) {
  const [row] = await tx
    .select({ first: min(issue.sortOrder) })
    .from(issue)
    .where(and(eq(issue.workspaceId, workspaceId), eq(issue.stateId, stateId)));
  return sortOrderBetween(undefined, row?.first ?? undefined);
}

const closedAt = (kind: string) =>
  kind === "completed" || kind === "canceled" ? new Date() : null;

export async function createIssue(
  workspaceId: string,
  creatorId: string,
  input: z.infer<typeof createIssueInput>,
  feedback?: Omit<typeof issueFeedback.$inferInsert, "issueId">,
) {
  const state = input.stateId
    ? await stateIn(workspaceId, input.stateId)
    : await defaultState(workspaceId);
  await Promise.all([
    checkLabels(workspaceId, input.labelIds),
    checkAssignee(workspaceId, input.assigneeId),
  ]);
  const made = await db.transaction(async (tx) => {
    // Taking the number and bumping it in one statement keeps numbers unique under parallel creates.
    const [counter] = await tx
      .update(team)
      .set({ nextNumber: sql`${team.nextNumber} + 1` })
      .where(and(eq(team.id, input.teamId), eq(team.workspaceId, workspaceId)))
      .returning({
        number: sql<number>`${team.nextNumber} - 1`,
        key: team.key,
      });
    if (!counter) throw badRequest("Unknown team");
    const [created] = await tx
      .insert(issue)
      .values({
        id: input.id,
        workspaceId,
        teamId: input.teamId,
        number: counter.number,
        title: input.title,
        description: input.description,
        stateId: state.id,
        priority: input.priority,
        assigneeId: input.assigneeId,
        creatorId,
        sortOrder: await topOfColumn(tx, workspaceId, state.id),
        completedAt: closedAt(state.kind),
      })
      .onConflictDoNothing({ target: issue.id })
      .returning({ id: issue.id });
    if (!created) return null;
    if (feedback)
      await tx
        .insert(issueFeedback)
        .values({ ...feedback, issueId: created.id });
    if (input.labelIds.length > 0) {
      await tx
        .insert(issueLabel)
        .values(
          input.labelIds.map((labelId) => ({ issueId: created.id, labelId })),
        );
    }
    return {
      id: created.id,
      identifier: identifier(counter.key, counter.number),
    };
  });
  if (made) return made;
  if (!input.id) throw new Error("Insert returned no row");
  return saveIssueAgain(workspaceId, creatorId, input.id, input);
}

async function saveIssueAgain(
  workspaceId: string,
  creatorId: string,
  id: string,
  {
    title,
    description,
    stateId,
    priority,
    assigneeId,
    labelIds,
  }: z.infer<typeof createIssueInput>,
) {
  await updateIssue(workspaceId, creatorId, {
    id,
    title,
    description,
    stateId,
    priority,
    assigneeId,
    labelIds,
  });
  const [saved] = await db
    .select({ key: team.key, number: issue.number })
    .from(issue)
    .innerJoin(team, eq(team.id, issue.teamId))
    .where(eq(issue.id, id));
  if (!saved) throw notFound("No such issue");
  return { id, identifier: identifier(saved.key, saved.number) };
}

async function defaultState(workspaceId: string) {
  const states = await db
    .select()
    .from(workflowState)
    .where(eq(workflowState.workspaceId, workspaceId))
    .orderBy(asc(workflowState.position));
  const state = states.find((s) => s.kind === "unstarted") ?? states[0];
  if (!state) throw badRequest("The workspace has no statuses");
  return state;
}

async function ownIssue(workspaceId: string, id: string) {
  const [row] = await db
    .select({
      id: issue.id,
      stateId: issue.stateId,
      priority: issue.priority,
      assigneeId: issue.assigneeId,
      title: issue.title,
    })
    .from(issue)
    .where(and(eq(issue.id, id), eq(issue.workspaceId, workspaceId)));
  if (!row) throw notFound("No such issue");
  return row;
}

// Stores changes as activity events. A quick repeat by the same person edits or drops their last event.
async function recordEvents(
  tx: Tx,
  issueId: string,
  actorId: string,
  changes: EventChange[],
) {
  if (changes.length === 0) return;
  const now = new Date();
  const recent = await tx
    .select()
    .from(issueEvent)
    .where(
      and(
        eq(issueEvent.issueId, issueId),
        eq(issueEvent.actorId, actorId),
        gt(issueEvent.createdAt, new Date(now.getTime() - MERGE_WINDOW_MS)),
      ),
    )
    .orderBy(desc(issueEvent.createdAt));
  for (const change of changes) {
    for (const write of eventWrites(change, actorId, recent, now)) {
      if (write.action === "insert") {
        await tx
          .insert(issueEvent)
          .values({ issueId, actorId, ...write.change });
      } else if (write.action === "update") {
        await tx
          .update(issueEvent)
          .set({ to: write.to, createdAt: now })
          .where(eq(issueEvent.id, write.id));
      } else {
        await tx.delete(issueEvent).where(eq(issueEvent.id, write.id));
      }
    }
  }
}

export async function updateIssue(
  workspaceId: string,
  actorId: string,
  input: z.infer<typeof updateIssueInput>,
) {
  const current = await ownIssue(workspaceId, input.id);
  const { id, labelIds, stateId, ...fields } = input;
  const currentLabels = labelIds ? await labelIdsOf([id]) : null;
  const changes = changesOf(
    { ...current, labelIds: currentLabels?.get(id) ?? [] },
    { ...fields, stateId, labelIds },
  );
  const state =
    stateId && stateId !== current.stateId
      ? await stateIn(workspaceId, stateId)
      : null;
  await Promise.all([
    labelIds ? checkLabels(workspaceId, labelIds) : null,
    checkAssignee(workspaceId, fields.assigneeId),
  ]);
  await db.transaction(async (tx) => {
    await tx
      .update(issue)
      .set({
        ...fields,
        updatedAt: new Date(),
        ...(state
          ? {
              stateId: state.id,
              completedAt: closedAt(state.kind),
              sortOrder: await topOfColumn(tx, workspaceId, state.id),
            }
          : {}),
      })
      .where(eq(issue.id, id));
    if (labelIds) {
      await tx.delete(issueLabel).where(eq(issueLabel.issueId, id));
      if (labelIds.length > 0) {
        await tx
          .insert(issueLabel)
          .values(
            [...new Set(labelIds)].map((labelId) => ({ issueId: id, labelId })),
          );
      }
    }
    await recordEvents(tx, id, actorId, changes);
  });
}

export async function moveIssue(
  workspaceId: string,
  actorId: string,
  input: z.infer<typeof moveIssueInput>,
) {
  const current = await ownIssue(workspaceId, input.id);
  const state = await stateIn(workspaceId, input.stateId);
  const neighbourIds = [input.beforeId, input.afterId].filter(
    (v): v is string => v !== null,
  );
  const neighbours =
    neighbourIds.length > 0
      ? await db
          .select({ id: issue.id, sortOrder: issue.sortOrder })
          .from(issue)
          .where(
            and(
              eq(issue.workspaceId, workspaceId),
              inArray(issue.id, neighbourIds),
            ),
          )
      : [];
  const orderOf = (id: string | null) =>
    neighbours.find((n) => n.id === id)?.sortOrder;
  const changedState = state.id !== current.stateId;
  await db.transaction(async (tx) => {
    await tx
      .update(issue)
      .set({
        stateId: state.id,
        sortOrder: sortOrderBetween(
          orderOf(input.beforeId),
          orderOf(input.afterId),
        ),
        updatedAt: new Date(),
        ...(changedState ? { completedAt: closedAt(state.kind) } : {}),
      })
      .where(eq(issue.id, input.id));
    await recordEvents(
      tx,
      input.id,
      actorId,
      changesOf({ ...current, labelIds: [] }, { stateId: state.id }),
    );
  });
}

export async function deleteIssue(workspaceId: string, id: string) {
  await ownIssue(workspaceId, id);
  await db.delete(issue).where(eq(issue.id, id));
}

export async function addComment(
  workspaceId: string,
  authorId: string,
  input: { id?: string; issueId: string; body: string },
) {
  await ownIssue(workspaceId, input.issueId);
  const [created] = await db
    .insert(comment)
    .values({
      id: input.id,
      issueId: input.issueId,
      authorId,
      body: input.body,
    })
    .onConflictDoNothing({ target: comment.id })
    .returning({ id: comment.id });
  if (!created) {
    if (!input.id) throw new Error("Insert returned no row");
    const earlier = await ownComment(workspaceId, input.id);
    if (earlier.authorId !== authorId) throw notFound("No such comment");
    return { id: earlier.id };
  }
  await db
    .update(issue)
    .set({ updatedAt: new Date() })
    .where(eq(issue.id, input.issueId));
  return created;
}

async function ownComment(workspaceId: string, id: string) {
  const [row] = await db
    .select({ id: comment.id, authorId: comment.authorId })
    .from(comment)
    .innerJoin(issue, eq(issue.id, comment.issueId))
    .where(and(eq(comment.id, id), eq(issue.workspaceId, workspaceId)));
  if (!row) throw notFound("No such comment");
  return row;
}

export async function editComment(
  workspaceId: string,
  viewerId: string,
  input: { id: string; body: string },
) {
  const row = await ownComment(workspaceId, input.id);
  if (row.authorId !== viewerId)
    throw badRequest("You can edit only your own comments");
  await db
    .update(comment)
    .set({ body: input.body, updatedAt: new Date() })
    .where(eq(comment.id, input.id));
}

export async function deleteComment(
  workspaceId: string,
  viewerId: string,
  canManage: boolean,
  id: string,
) {
  const row = await ownComment(workspaceId, id);
  if (row.authorId !== viewerId && !canManage) {
    throw badRequest("You can delete only your own comments");
  }
  await db.delete(comment).where(eq(comment.id, id));
}

export async function openIssueCounts(workspaceIds: string[]) {
  if (workspaceIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ workspaceId: issue.workspaceId, open: count() })
    .from(issue)
    .where(
      and(inArray(issue.workspaceId, workspaceIds), isNull(issue.completedAt)),
    )
    .groupBy(issue.workspaceId);
  return new Map(rows.map((row) => [row.workspaceId, row.open]));
}
