import type { Role } from "~/features/workspaces/workspaces";
import { assignMemberColors } from "@soroi/suite";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  label,
  team,
  workflowState,
} from "~/features/workspaces/server/schema";
import {
  defaultLabels,
  defaultStates,
  teamKeyFromName,
} from "~/features/workspaces/workspaces";
import { db, pool } from "~/platform/db";
import { badRequest } from "~/platform/trpc";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function seedWorkspace(
  tx: Tx,
  workspaceId: string,
  teamName: string,
) {
  await tx.insert(team).values({
    workspaceId,
    name: teamName,
    key: teamKeyFromName(teamName),
  });
  await tx
    .insert(workflowState)
    .values(
      defaultStates.map((s, position) => ({ ...s, workspaceId, position })),
    );
  await tx
    .insert(label)
    .values(defaultLabels.map((l) => ({ ...l, workspaceId })));
}

// Soroi Account creates workspaces, so Issues adds the default team, states and labels on first use.
export async function ensureWorkspaceSetup(workspaceId: string, name: string) {
  const ready = () =>
    db
      .select({ id: workflowState.id })
      .from(workflowState)
      .where(eq(workflowState.workspaceId, workspaceId))
      .limit(1);
  if ((await ready()).length > 0) return;
  await db.transaction(async (tx) => {
    // Two first requests at once must not add the defaults twice.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${workspaceId}))`,
    );
    const [again] = await tx
      .select({ id: workflowState.id })
      .from(workflowState)
      .where(eq(workflowState.workspaceId, workspaceId))
      .limit(1);
    if (!again) await seedWorkspace(tx, workspaceId, name);
  });
}

export async function workspaceOverview(workspaceId: string) {
  const [teams, states, labels, members] = await Promise.all([
    db
      .select()
      .from(team)
      .where(eq(team.workspaceId, workspaceId))
      .orderBy(asc(team.createdAt)),
    db
      .select()
      .from(workflowState)
      .where(eq(workflowState.workspaceId, workspaceId))
      .orderBy(asc(workflowState.position)),
    db
      .select()
      .from(label)
      .where(eq(label.workspaceId, workspaceId))
      .orderBy(asc(label.name)),
    workspaceMembers(workspaceId),
  ]);
  return {
    teams: teams.map((t) => ({ id: t.id, key: t.key, name: t.name })),
    states: states.map((s) => ({
      id: s.id,
      name: s.name,
      kind: s.kind,
      tone: s.tone,
    })),
    labels: labels.map((l) => ({ id: l.id, name: l.name, tone: l.tone })),
    members,
  };
}

// Reads the suite's identity tables directly. `auth.workspaces.members` needs a signed-in session in the
// workspace, and MCP calls come from Account's relay without one.
// The colour is read through to_jsonb, so this works before Account's migration adds the column.
export async function workspaceMembers(workspaceId: string) {
  const { rows } = await pool.query<{
    id: string;
    email: string;
    name: string | null;
    image: string | null;
    role: Role;
    picked_color: string | null;
    joined_at: Date;
  }>(
    `select u.id::text, u.email, coalesce(nullif(to_jsonb(m)->>'name', ''), u.name) as name, u.image, m.role,
       to_jsonb(m)->>'color' as picked_color,
       m.created_at as joined_at
     from auth.members m join auth.users u on u.id = m.user_id
     where m.workspace_id = $1 order by m.created_at`,
    [workspaceId],
  );
  const colors = assignMemberColors(
    workspaceId,
    rows.map((row) => ({
      userId: row.id,
      color: row.picked_color,
      joinedAt: row.joined_at,
    })),
  );
  return rows.map(({ picked_color: _picked, joined_at: _joined, ...row }) => ({
    ...row,
    color: colors.get(row.id) ?? null,
  }));
}

export async function createTeam(
  workspaceId: string,
  input: { name: string; key: string },
) {
  const [existing] = await db
    .select({ id: team.id })
    .from(team)
    .where(and(eq(team.workspaceId, workspaceId), eq(team.key, input.key)));
  if (existing) throw badRequest(`Another team already uses ${input.key}`);
  const [created] = await db
    .insert(team)
    .values({ workspaceId, name: input.name, key: input.key })
    .returning({ id: team.id });
  return created;
}

export async function renameTeam(
  workspaceId: string,
  input: { id: string; name: string },
) {
  await db
    .update(team)
    .set({ name: input.name })
    .where(and(eq(team.id, input.id), eq(team.workspaceId, workspaceId)));
}

export async function deleteTeam(workspaceId: string, teamId: string) {
  const teams = await db
    .select({ id: team.id })
    .from(team)
    .where(eq(team.workspaceId, workspaceId));
  if (teams.length <= 1) throw badRequest("A workspace needs one team");
  await db
    .delete(team)
    .where(and(eq(team.id, teamId), eq(team.workspaceId, workspaceId)));
}

export async function createLabel(
  workspaceId: string,
  input: { name: string; tone: (typeof label.$inferInsert)["tone"] },
) {
  const [existing] = await db
    .select({ id: label.id })
    .from(label)
    .where(and(eq(label.workspaceId, workspaceId), eq(label.name, input.name)));
  if (existing) throw badRequest(`There is already a ${input.name} label`);
  const [created] = await db
    .insert(label)
    .values({ workspaceId, ...input })
    .returning({ id: label.id });
  return created;
}

export async function deleteLabel(workspaceId: string, labelId: string) {
  await db
    .delete(label)
    .where(and(eq(label.id, labelId), eq(label.workspaceId, workspaceId)));
}
