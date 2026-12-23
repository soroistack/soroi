import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { PROJECT_COLOR_IDS } from "~/features/projects/project-colors";
import { client, project } from "~/features/projects/server/schema";

export type ClientRow = {
  id: string;
  name: string;
  // Cents per hour in the client's currency. Members always get null: prices are for owners and admins.
  hourlyRate: number | null;
  currency: string;
  archived: boolean;
};
export type ProjectRow = {
  id: string;
  name: string;
  color: string;
  clientId: string | null;
  clientName: string | null;
  // Null for members: the client's multiplier is for owners and admins.
  billPercent: number | null;
  archived: boolean;
};

const notFound = (what: string) =>
  new TRPCError({ code: "NOT_FOUND", message: `${what} not found.` });

function requireAdmin(actor: Actor) {
  if (!actor.isAdmin) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only owners and admins can change clients and projects.",
    });
  }
}

function isUniqueViolation(error: unknown) {
  const cause = (error as { cause?: { code?: string } }).cause;
  return (
    (error as { code?: string }).code === "23505" || cause?.code === "23505"
  );
}

async function nameTaken<T>(what: string, run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new TRPCError({
        code: "CONFLICT",
        message: `A ${what} with this name already exists.`,
      });
    }
    throw error;
  }
}

export async function listCatalog(db: DbOrTx, actor: Actor) {
  const [clients, projects] = await Promise.all([
    db
      .select({
        id: client.id,
        name: client.name,
        hourlyRate: client.hourlyRate,
        currency: client.currency,
        archived: sql<boolean>`${client.archivedAt} is not null`,
      })
      .from(client)
      .where(eq(client.workspaceId, actor.workspaceId))
      .orderBy(asc(sql`lower(${client.name})`)),
    db
      .select({
        id: project.id,
        name: project.name,
        color: project.color,
        clientId: project.clientId,
        clientName: client.name,
        billPercent: project.billPercent,
        archived: sql<boolean>`${project.archivedAt} is not null`,
      })
      .from(project)
      .leftJoin(client, eq(client.id, project.clientId))
      .where(eq(project.workspaceId, actor.workspaceId))
      .orderBy(asc(sql`lower(${project.name})`)),
  ]);
  return {
    clients: clients.map((row) => ({
      ...row,
      hourlyRate: actor.isAdmin ? row.hourlyRate : null,
    })) as ClientRow[],
    projects: (projects as ProjectRow[]).map((item) => ({
      ...item,
      billPercent: actor.isAdmin ? item.billPercent : null,
    })),
  };
}

export async function requireProject(
  db: DbOrTx,
  actor: Actor,
  projectId: string,
) {
  const [row] = await db
    .select()
    .from(project)
    .where(
      and(
        eq(project.id, projectId),
        eq(project.workspaceId, actor.workspaceId),
      ),
    );
  if (!row) throw notFound("Project");
  return row;
}

async function requireClient(db: DbOrTx, actor: Actor, clientId: string) {
  const [row] = await db
    .select()
    .from(client)
    .where(
      and(eq(client.id, clientId), eq(client.workspaceId, actor.workspaceId)),
    );
  if (!row) throw notFound("Client");
  return row;
}

export async function createClient(
  db: DbOrTx,
  actor: Actor,
  input: { name: string; hourlyRate?: number | null; currency?: string },
) {
  requireAdmin(actor);
  const [row] = await nameTaken("client", () =>
    db
      .insert(client)
      .values({
        workspaceId: actor.workspaceId,
        name: input.name,
        hourlyRate: input.hourlyRate ?? null,
        ...(input.currency ? { currency: input.currency } : {}),
      })
      .returning({ id: client.id }),
  );
  return row!;
}

export async function updateClient(
  db: DbOrTx,
  actor: Actor,
  clientId: string,
  input: {
    name?: string;
    hourlyRate?: number | null;
    currency?: string;
    archived?: boolean;
  },
) {
  requireAdmin(actor);
  await requireClient(db, actor, clientId);
  await nameTaken("client", () =>
    db
      .update(client)
      .set({
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.hourlyRate === undefined
          ? {}
          : { hourlyRate: input.hourlyRate }),
        ...(input.currency === undefined ? {} : { currency: input.currency }),
        ...(input.archived === undefined
          ? {}
          : { archivedAt: input.archived ? new Date() : null }),
      })
      .where(eq(client.id, clientId)),
  );
  return { ok: true as const };
}

function nextColor(used: number) {
  return PROJECT_COLOR_IDS[used % PROJECT_COLOR_IDS.length]!;
}

export async function createProject(
  db: DbOrTx,
  actor: Actor,
  input: {
    name: string;
    clientId?: string | null;
    color?: string;
    billPercent?: number;
  },
) {
  requireAdmin(actor);
  if (input.clientId) await requireClient(db, actor, input.clientId);
  const [{ count } = { count: 0 }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(project)
    .where(eq(project.workspaceId, actor.workspaceId));
  const [row] = await nameTaken("project", () =>
    db
      .insert(project)
      .values({
        workspaceId: actor.workspaceId,
        name: input.name,
        clientId: input.clientId ?? null,
        color: input.color ?? nextColor(count),
        billPercent: input.billPercent ?? 100,
      })
      .returning({ id: project.id }),
  );
  return row!;
}

export async function updateProject(
  db: DbOrTx,
  actor: Actor,
  projectId: string,
  input: {
    name?: string;
    clientId?: string | null;
    color?: string;
    billPercent?: number;
    archived?: boolean;
  },
) {
  requireAdmin(actor);
  await requireProject(db, actor, projectId);
  if (input.clientId) await requireClient(db, actor, input.clientId);
  await nameTaken("project", () =>
    db
      .update(project)
      .set({
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.clientId === undefined ? {} : { clientId: input.clientId }),
        ...(input.color === undefined ? {} : { color: input.color }),
        ...(input.billPercent === undefined
          ? {}
          : { billPercent: input.billPercent }),
        ...(input.archived === undefined
          ? {}
          : { archivedAt: input.archived ? new Date() : null }),
      })
      .where(eq(project.id, projectId)),
  );
  return { ok: true as const };
}

// For MCP and API callers: a project by id or by its name, case ignored. Archived projects are left out.
export async function findProject(db: DbOrTx, actor: Actor, ref: string) {
  const text = ref.trim();
  const [row] = await db
    .select({ id: project.id, name: project.name })
    .from(project)
    .where(
      and(
        eq(project.workspaceId, actor.workspaceId),
        isNull(project.archivedAt),
        /^[0-9a-f-]{36}$/i.test(text)
          ? eq(project.id, text)
          : sql`lower(${project.name}) = lower(${text})`,
      ),
    );
  return row ?? null;
}

export async function findClient(db: DbOrTx, actor: Actor, ref: string) {
  const text = ref.trim();
  const [row] = await db
    .select({ id: client.id, name: client.name })
    .from(client)
    .where(
      and(
        eq(client.workspaceId, actor.workspaceId),
        /^[0-9a-f-]{36}$/i.test(text)
          ? eq(client.id, text)
          : sql`lower(${client.name}) = lower(${text})`,
      ),
    );
  return row ?? null;
}
