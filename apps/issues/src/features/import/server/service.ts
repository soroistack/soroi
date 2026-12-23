import type { z } from "zod/v4";
import type {
  ImportedIssue,
  importIssuesInput,
  knownIssuesInput,
} from "~/features/import/imported-issue";
import type { KnownIssues } from "~/features/import/plan-issues";
import { and, eq, gt, inArray, min, sql } from "drizzle-orm";
import { SORT_STEP } from "~/features/issues/issues";
import { issue, issueLabel } from "~/features/issues/server/schema";
import {
  label,
  team,
  workflowState,
} from "~/features/workspaces/server/schema";
import { workspaceMembers } from "~/features/workspaces/server/service";
import { freeTone, orderStates } from "~/features/workspaces/workspaces";
import { db } from "~/platform/db";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const edited = sql<boolean>`${issue.updatedAt} > ${issue.importedAt}`;

export async function knownIssues(
  workspaceId: string,
  input: z.infer<typeof knownIssuesInput>,
): Promise<KnownIssues> {
  const [issues, startedTeams] = await Promise.all([
    db
      .select({ importId: sql<string>`${issue.importId}`, edited })
      .from(issue)
      .where(
        and(
          eq(issue.workspaceId, workspaceId),
          eq(issue.importSource, input.source),
          inArray(issue.importId, input.importIds),
        ),
      ),
    db
      .select({ key: team.key })
      .from(team)
      .where(and(eq(team.workspaceId, workspaceId), gt(team.nextNumber, 1))),
  ]);
  return { issues, startedTeams: startedTeams.map((row) => row.key) };
}

const lower = (name: string) => name.toLowerCase();

function found<T>(row: T | undefined): T {
  if (row === undefined) throw new Error("The import lost a row");
  return row;
}

async function teamsFor(tx: Tx, workspaceId: string, issues: ImportedIssue[]) {
  // The lock keeps a new issue or feedback from taking a number this batch gives out.
  const teams = await tx
    .select()
    .from(team)
    .where(eq(team.workspaceId, workspaceId))
    .orderBy(team.id)
    .for("update");
  const byKey = new Map(teams.map((row) => [row.key, row]));
  for (const { team: wanted } of issues) {
    if (byKey.has(wanted.key)) continue;
    const [created] = await tx
      .insert(team)
      .values({ workspaceId, ...wanted })
      .returning();
    byKey.set(wanted.key, found(created));
  }
  return byKey;
}

async function statesFor(tx: Tx, workspaceId: string, issues: ImportedIssue[]) {
  const states = await tx
    .select()
    .from(workflowState)
    .where(eq(workflowState.workspaceId, workspaceId));
  const byName = new Map(states.map((row) => [lower(row.name), row]));
  const missing = issues.filter((row) => !byName.has(lower(row.state.name)));
  if (missing.length === 0) return byName;
  for (const { state } of missing) {
    if (byName.has(lower(state.name))) continue;
    const [created] = await tx
      .insert(workflowState)
      .values({
        workspaceId,
        ...state,
        tone: "gray",
        position: Math.max(...states.map((s) => s.position)) + 1,
      })
      .returning();
    states.push(found(created));
    byName.set(lower(state.name), found(created));
  }
  for (const [position, state] of orderStates(states).entries())
    await tx
      .update(workflowState)
      .set({ position })
      .where(eq(workflowState.id, state.id));
  return byName;
}

async function labelsFor(tx: Tx, workspaceId: string, issues: ImportedIssue[]) {
  const labels = await tx
    .select()
    .from(label)
    .where(eq(label.workspaceId, workspaceId));
  const byName = new Map(labels.map((row) => [lower(row.name), row.id]));
  for (const name of issues.flatMap((row) => row.labels)) {
    if (byName.has(lower(name))) continue;
    const [created] = await tx
      .insert(label)
      .values({ workspaceId, name, tone: freeTone(labels) })
      .returning();
    labels.push(found(created));
    byName.set(lower(name), found(created).id);
  }
  return byName;
}

/**
 * Writes one batch in one transaction. An issue imported before is updated in place, unless someone
 * changed it here after that. Missing teams, statuses and labels are added.
 */
export async function importIssues(
  workspaceId: string,
  userId: string,
  { source, issues }: z.infer<typeof importIssuesInput>,
) {
  const members = await workspaceMembers(workspaceId);
  await db.transaction(async (tx) => {
    // Two imports at once must not add the same team, status or issue twice.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${workspaceId}))`,
    );
    const teams = await teamsFor(tx, workspaceId, issues);
    const states = await statesFor(tx, workspaceId, issues);
    const labels = await labelsFor(tx, workspaceId, issues);
    const before = await tx
      .select({
        id: issue.id,
        importId: issue.importId,
        completedAt: issue.completedAt,
        edited,
      })
      .from(issue)
      .where(
        and(
          eq(issue.workspaceId, workspaceId),
          eq(issue.importSource, source),
          inArray(
            issue.importId,
            issues.map((row) => row.importId),
          ),
        ),
      )
      // An edit saved while this batch runs shows in `edited`.
      .for("update");
    const existing = new Map(before.map((row) => [row.importId, row]));
    const tops = new Map(
      (
        await tx
          .select({ stateId: issue.stateId, top: min(issue.sortOrder) })
          .from(issue)
          .where(eq(issue.workspaceId, workspaceId))
          .groupBy(issue.stateId)
      ).map((row) => [row.stateId, row.top ?? 0]),
    );
    const now = new Date();

    for (const row of issues) {
      const old = existing.get(row.importId);
      if (old?.edited) continue;
      const state = found(states.get(lower(row.state.name)));
      const closed = state.kind === "completed" || state.kind === "canceled";
      const fields = {
        title: row.title,
        description: row.description,
        stateId: state.id,
        priority: row.priority,
        assigneeId: members.some((m) => m.id === row.assigneeId)
          ? row.assigneeId
          : null,
        completedAt: closed
          ? (row.completedAt ?? old?.completedAt ?? now)
          : null,
        updatedAt: now,
        importedAt: now,
      };
      let id = old?.id;
      if (id) {
        await tx.update(issue).set(fields).where(eq(issue.id, id));
        await tx.delete(issueLabel).where(eq(issueLabel.issueId, id));
      } else {
        const target = found(teams.get(row.team.key));
        // Numbers are never reused, so a number the team already passed becomes the next free one.
        const number = Math.max(row.number ?? 0, target.nextNumber);
        target.nextNumber = number + 1;
        const sortOrder = (tops.get(state.id) ?? 0) - SORT_STEP;
        tops.set(state.id, sortOrder);
        const [created] = await tx
          .insert(issue)
          .values({
            ...fields,
            workspaceId,
            teamId: target.id,
            number,
            creatorId: userId,
            sortOrder,
            createdAt: row.createdAt ?? now,
            importSource: source,
            importId: row.importId,
          })
          .returning({ id: issue.id });
        id = found(created).id;
      }
      const labelIds = new Set(
        row.labels.map((n) => found(labels.get(lower(n)))),
      );
      if (labelIds.size > 0)
        await tx
          .insert(issueLabel)
          .values([...labelIds].map((labelId) => ({ issueId: id, labelId })));
    }
    for (const row of teams.values())
      await tx
        .update(team)
        .set({
          nextNumber: sql`greatest(${team.nextNumber}, ${row.nextNumber})`,
        })
        .where(eq(team.id, row.id));
  });
}
