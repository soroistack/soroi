import type {
  EditIncidentInput,
  NewIncidentInput,
} from "~/features/incidents/incident-input";
import type { Actor } from "~/platform/actor";
import type { StatusDbOrTx } from "~/platform/postgres";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  editIncidentInput,
  newIncidentInput,
  postmortemInput,
  updateInput,
} from "~/features/incidents/incident-input";
import {
  incident,
  incidentMonitor,
  incidentUpdate,
} from "~/features/incidents/server/schema";
import {
  currentStatus,
  isFinal,
  statusesOf,
} from "~/features/incidents/statuses";
import { authUser } from "~/features/members/server/auth-tables";
import { monitor } from "~/features/monitors/server/schema";

type IncidentRow = typeof incident.$inferSelect;

const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "No such incident." });

const bad = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

export async function requireIncident(
  db: StatusDbOrTx,
  actor: Actor,
  id: string,
) {
  const [row] = await db
    .select()
    .from(incident)
    .where(
      and(eq(incident.id, id), eq(incident.workspaceId, actor.workspaceId)),
    );
  if (!row) throw notFound();
  return row;
}

// Only monitors of the actor's workspace can be linked.
async function ownMonitorIds(db: StatusDbOrTx, actor: Actor, ids: string[]) {
  if (ids.length === 0) return [];
  const rows = await db
    .select({ id: monitor.id })
    .from(monitor)
    .where(
      and(inArray(monitor.id, ids), eq(monitor.workspaceId, actor.workspaceId)),
    );
  if (rows.length !== new Set(ids).size)
    throw bad("A monitor is not in this workspace.");
  return rows.map((row) => row.id);
}

async function linkMonitors(
  db: StatusDbOrTx,
  incidentId: string,
  monitorIds: string[],
) {
  await db
    .delete(incidentMonitor)
    .where(eq(incidentMonitor.incidentId, incidentId));
  if (monitorIds.length > 0) {
    await db
      .insert(incidentMonitor)
      .values(monitorIds.map((monitorId) => ({ incidentId, monitorId })));
  }
}

async function monitorLinks(db: StatusDbOrTx, incidentIds: string[]) {
  if (incidentIds.length === 0) return [];
  return db
    .select({
      incidentId: incidentMonitor.incidentId,
      monitorId: incidentMonitor.monitorId,
      name: monitor.name,
    })
    .from(incidentMonitor)
    .innerJoin(monitor, eq(monitor.id, incidentMonitor.monitorId))
    .where(inArray(incidentMonitor.incidentId, incidentIds))
    .orderBy(asc(sql`lower(${monitor.name})`));
}

function view(
  row: IncidentRow,
  links: Awaited<ReturnType<typeof monitorLinks>>,
  now: Date,
) {
  return {
    id: row.id,
    kind: row.kind as "incident" | "maintenance",
    title: row.title,
    impact: row.impact,
    status: currentStatus(row, now),
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    resolvedAt: row.resolvedAt,
    hasPostmortem: row.postmortem !== null,
    updatedAt: row.updatedAt,
    monitors: links
      .filter((link) => link.incidentId === row.id)
      .map((link) => ({ id: link.monitorId, name: link.name })),
  };
}

export type IncidentSummary = ReturnType<typeof view>;

export async function listIncidents(
  db: StatusDbOrTx,
  actor: Actor,
  options: { monitorId?: string; limit?: number } = {},
  now = new Date(),
) {
  const rows = await db
    .select()
    .from(incident)
    .where(
      and(
        eq(incident.workspaceId, actor.workspaceId),
        options.monitorId
          ? inArray(
              incident.id,
              db
                .select({ id: incidentMonitor.incidentId })
                .from(incidentMonitor)
                .where(eq(incidentMonitor.monitorId, options.monitorId)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(incident.startsAt))
    .limit(options.limit ?? 200);
  const links = await monitorLinks(
    db,
    rows.map((row) => row.id),
  );
  return rows.map((row) => view(row, links, now));
}

export async function getIncident(
  db: StatusDbOrTx,
  actor: Actor,
  id: string,
  now = new Date(),
) {
  const row = await requireIncident(db, actor, id);
  const [links, updates] = await Promise.all([
    monitorLinks(db, [row.id]),
    db
      .select({
        id: incidentUpdate.id,
        status: incidentUpdate.status,
        body: incidentUpdate.body,
        createdAt: incidentUpdate.createdAt,
        author: sql<
          string | null
        >`coalesce(nullif(${authUser.name}, ''), ${authUser.email})`,
      })
      .from(incidentUpdate)
      .leftJoin(authUser, eq(authUser.id, incidentUpdate.createdBy))
      .where(eq(incidentUpdate.incidentId, row.id))
      .orderBy(desc(incidentUpdate.createdAt)),
  ]);
  return {
    ...view(row, links, now),
    postmortem: row.postmortem,
    postmortemAt: row.postmortemAt,
    updates,
  };
}

export async function createIncident(
  db: StatusDbOrTx,
  actor: Actor,
  input: NewIncidentInput,
) {
  const values = newIncidentInput.parse(input);
  if (values.kind === "maintenance" && values.endsAt <= values.startsAt) {
    throw bad("The end must be after the start.");
  }
  const monitorIds = await ownMonitorIds(db, actor, values.monitorIds);
  const status = values.kind === "incident" ? values.status : "scheduled";
  const made = await db.transaction(async (tx) => {
    const now = new Date();
    const [row] = await tx
      .insert(incident)
      .values({
        id: values.id,
        workspaceId: actor.workspaceId,
        kind: values.kind,
        title: values.title,
        impact: values.kind === "incident" ? values.impact : "maintenance",
        status,
        startsAt: values.kind === "incident" ? now : values.startsAt,
        endsAt: values.kind === "incident" ? null : values.endsAt,
        resolvedAt: isFinal(status) ? now : null,
        createdBy: actor.userId,
      })
      .onConflictDoNothing({ target: incident.id })
      .returning();
    if (!row) return null;
    await linkMonitors(tx, row.id, monitorIds);
    await tx.insert(incidentUpdate).values({
      id: values.id,
      incidentId: row.id,
      status,
      body: values.body,
      createdBy: actor.userId,
    });
    return row;
  });
  return made ?? saveIncidentAgain(db, actor, values.id!, values);
}

async function saveIncidentAgain(
  db: StatusDbOrTx,
  actor: Actor,
  id: string,
  values: NewIncidentInput,
) {
  const row = await editIncident(db, actor, id, values);
  await db
    .update(incidentUpdate)
    .set({ body: values.body })
    .where(and(eq(incidentUpdate.id, id), eq(incidentUpdate.incidentId, id)));
  return row;
}

export async function postUpdate(
  db: StatusDbOrTx,
  actor: Actor,
  id: string,
  input: { updateId?: string; status: string; body: string },
) {
  const row = await requireIncident(db, actor, id);
  const values = updateInput.parse(input);
  if (!statusesOf(row.kind as "incident").includes(values.status)) {
    throw bad(
      `An ${row.kind === "incident" ? "incident" : "maintenance"} update needs one of: ${statusesOf(row.kind as "incident").join(", ")}.`,
    );
  }
  const now = new Date();
  return db.transaction(async (tx) => {
    const [posted] = await tx
      .insert(incidentUpdate)
      .values({
        id: values.updateId,
        incidentId: row.id,
        status: values.status,
        body: values.body,
        createdBy: actor.userId,
        createdAt: now,
      })
      .onConflictDoNothing({ target: incidentUpdate.id })
      .returning({ id: incidentUpdate.id });
    if (!posted) return row;
    const [updated] = await tx
      .update(incident)
      .set({
        status: values.status,
        resolvedAt: isFinal(values.status) ? (row.resolvedAt ?? now) : null,
        updatedAt: now,
      })
      .where(eq(incident.id, row.id))
      .returning();
    return updated!;
  });
}

export async function editIncident(
  db: StatusDbOrTx,
  actor: Actor,
  id: string,
  input: EditIncidentInput,
) {
  const row = await requireIncident(db, actor, id);
  const values = editIncidentInput.parse(input);
  const startsAt =
    row.kind === "maintenance"
      ? (values.startsAt ?? row.startsAt)
      : row.startsAt;
  const endsAt =
    row.kind === "maintenance" ? (values.endsAt ?? row.endsAt) : null;
  if (endsAt && endsAt <= startsAt)
    throw bad("The end must be after the start.");
  const monitorIds = await ownMonitorIds(db, actor, values.monitorIds);
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(incident)
      .set({
        title: values.title,
        impact:
          row.kind === "incident"
            ? (values.impact ?? row.impact)
            : "maintenance",
        startsAt,
        endsAt,
        updatedAt: new Date(),
      })
      .where(eq(incident.id, row.id))
      .returning();
    await linkMonitors(tx, row.id, monitorIds);
    return updated!;
  });
}

export async function savePostmortem(
  db: StatusDbOrTx,
  actor: Actor,
  id: string,
  markdown: string | null,
) {
  const row = await requireIncident(db, actor, id);
  if (row.kind !== "incident") throw bad("Only incidents have a postmortem.");
  const text = postmortemInput.parse(markdown);
  const [updated] = await db
    .update(incident)
    .set({
      postmortem: text,
      postmortemAt: text ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(incident.id, row.id))
    .returning();
  return updated!;
}

export async function deleteIncident(
  db: StatusDbOrTx,
  actor: Actor,
  id: string,
) {
  const row = await requireIncident(db, actor, id);
  await db.delete(incident).where(eq(incident.id, row.id));
}
