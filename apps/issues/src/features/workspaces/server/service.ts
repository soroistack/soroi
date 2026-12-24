import type { Role, StateKind } from "~/features/workspaces/workspaces";
import { assignMemberColors } from "@soroi/suite";
import { and, asc, eq, sql } from "drizzle-orm";
import { issue } from "~/features/issues/server/schema";
import {
  label,
  team,
  workflowState,
} from "~/features/workspaces/server/schema";
import {
  defaultLabels,
  defaultStates,
  moveStateOrder,
  orderStates,
  stateKindLabels,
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

// A workspace that never opened Issues has no team yet. The browser adds it on the first request;
// calls without a session (MCP, feedback) add it here.
export async function setUpWorkspace(workspaceId: string) {
  const { rows } = await pool.query<{ name: string }>(
    "select name from auth.workspaces where id = $1",
    [workspaceId],
  );
  if (rows[0]) await ensureWorkspaceSetup(workspaceId, rows[0].name);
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
// The colour, name and e-mail of the member are read through to_jsonb, so this works before Account's migration adds the columns.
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
    `select u.id::text, coalesce(to_jsonb(m)->>'email', u.email) as email, coalesce(nullif(to_jsonb(m)->>'name', ''), u.name) as name, u.image, m.role,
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

type StateTone = (typeof workflowState.$inferInsert)["tone"];

async function statesOf(tx: Tx, workspaceId: string) {
  return tx
    .select()
    .from(workflowState)
    .where(eq(workflowState.workspaceId, workspaceId));
}

async function savePositions(tx: Tx, ids: string[]) {
  for (const [position, id] of ids.entries())
    await tx
      .update(workflowState)
      .set({ position })
      .where(eq(workflowState.id, id));
}

function checkFreeName(
  states: { id: string; name: string }[],
  name: string,
  ownId?: string,
) {
  const taken = states.some(
    (s) => s.id !== ownId && s.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) throw badRequest(`There is already a ${name} status`);
}

export async function createState(
  workspaceId: string,
  input: { name: string; kind: StateKind; tone: StateTone },
) {
  return db.transaction(async (tx) => {
    const states = await statesOf(tx, workspaceId);
    checkFreeName(states, input.name);
    return addState(tx, workspaceId, states, input);
  });
}

async function addState(
  tx: Tx,
  workspaceId: string,
  states: (typeof workflowState.$inferSelect)[],
  input: { name: string; kind: StateKind; tone: StateTone },
) {
  const [created] = await tx
    .insert(workflowState)
    .values({
      workspaceId,
      ...input,
      position: Math.max(-1, ...states.map((s) => s.position)) + 1,
    })
    .returning();
  if (!created) throw badRequest("Could not add the status");
  await savePositions(
    tx,
    orderStates([...states, created]).map((s) => s.id),
  );
  return { id: created.id };
}

// The status for feedback of users. The first feedback adds it, so other workspaces never see a Triage column.
// A status the team already named Triage takes the feedback, whatever its kind.
export async function triageStateId(workspaceId: string) {
  return db.transaction(async (tx) => {
    // Two first reports at once must not add it twice.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${workspaceId}))`,
    );
    const states = orderStates(await statesOf(tx, workspaceId));
    const found =
      states.find((s) => s.kind === "triage") ??
      states.find((s) => s.name.toLowerCase() === "triage");
    if (found) return found.id;
    const created = await addState(tx, workspaceId, states, {
      name: "Triage",
      kind: "triage",
      tone: "orange",
    });
    return created.id;
  });
}

export async function updateState(
  workspaceId: string,
  input: { id: string; name: string; tone: StateTone },
) {
  await db.transaction(async (tx) => {
    checkFreeName(await statesOf(tx, workspaceId), input.name, input.id);
    await tx
      .update(workflowState)
      .set({ name: input.name, tone: input.tone })
      .where(
        and(
          eq(workflowState.id, input.id),
          eq(workflowState.workspaceId, workspaceId),
        ),
      );
  });
}

export async function moveState(
  workspaceId: string,
  input: { id: string; direction: "up" | "down" },
) {
  await db.transaction(async (tx) => {
    const states = await statesOf(tx, workspaceId);
    await savePositions(tx, moveStateOrder(states, input.id, input.direction));
  });
}

// The board needs every kind, so the last status of a kind stays. Its issues move to the
// next status of the same kind, so done issues stay done.
export async function deleteState(workspaceId: string, stateId: string) {
  await db.transaction(async (tx) => {
    const states = orderStates(await statesOf(tx, workspaceId));
    const gone = states.find((s) => s.id === stateId);
    if (!gone) throw badRequest("Unknown status");
    const next = states.find((s) => s.kind === gone.kind && s.id !== gone.id);
    if (!next)
      throw badRequest(
        `Keep at least one ${stateKindLabels[gone.kind].toLowerCase()} status`,
      );
    await tx
      .update(issue)
      .set({ stateId: next.id })
      .where(
        and(eq(issue.workspaceId, workspaceId), eq(issue.stateId, gone.id)),
      );
    await tx.delete(workflowState).where(eq(workflowState.id, gone.id));
  });
}
