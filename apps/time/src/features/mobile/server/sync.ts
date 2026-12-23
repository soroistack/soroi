import type { Actor } from "~/platform/actor";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, gte, isNull, lt, or } from "drizzle-orm";
import { z } from "zod/v4";
import {
  addDays,
  isDate,
  localDate,
  mondayOf,
  startOfDay,
} from "~/features/clock/zone";
import { entry, entryChange } from "~/features/entries/server/schema";
import {
  createEntry,
  deleteEntry,
  entryColumns,
  recentWork,
  startTimer,
  stopTimer,
  updateEntry,
} from "~/features/entries/server/service";
import {
  displayName,
  workspaceMembers,
} from "~/features/members/server/members";
import { project } from "~/features/projects/server/schema";
import { listCatalog } from "~/features/projects/server/service";
import { registerDevice } from "~/features/push/server/service";
import {
  listQuestions,
  replyToQuestion,
} from "~/features/questions/server/service";
import { db } from "~/platform/db";

// The phone keeps this many weeks before the current one. Older weeks come when the person opens them.
export const PHONE_WEEKS = 4;

const at = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value));
const description = z.string().trim().max(500);
const projectId = z.uuid().nullable();
const base = z.string().max(40).nullable().optional();
const opId = z.string().min(1).max(64);

// Changes the phone made, oldest first. The phone picks every id, so an op it sends twice is applied once.
const opSchema = z.discriminatedUnion("kind", [
  z.object({
    op: opId,
    kind: z.literal("start"),
    id: z.uuid(),
    at,
    description,
    projectId,
  }),
  z.object({ op: opId, kind: z.literal("stop"), id: z.uuid(), at }),
  z.object({
    op: opId,
    kind: z.literal("create"),
    id: z.uuid(),
    description,
    projectId,
    startedAt: at,
    endedAt: at,
  }),
  z.object({
    op: opId,
    kind: z.literal("update"),
    id: z.uuid(),
    // updatedAt of the entry when the phone last got it. Null for an entry the phone made itself.
    base,
    description: description.optional(),
    projectId: projectId.optional(),
    startedAt: at.optional(),
    endedAt: at.nullable().optional(),
  }),
  z.object({ op: opId, kind: z.literal("delete"), id: z.uuid(), base }),
  z.object({
    op: opId,
    kind: z.literal("reply"),
    id: z.uuid(),
    questionId: z.uuid(),
    body: z.string().trim().min(1).max(4000),
  }),
]);

export type PhoneOp = z.infer<typeof opSchema>;
export type OpResult =
  // `note` tells the person what the server changed to save it.
  | { op: string; ok: true; note?: string }
  | { op: string; ok: false; error: string };

export const syncInput = z.object({
  ops: z.array(z.unknown()).max(500).default([]),
  // A Monday before the kept weeks, when the person opened an older week.
  from: z.string().refine(isDate).optional(),
  pushToken: z.string().max(200).optional(),
});

async function ownEntry(actor: Actor, id: string) {
  const [row] = await db
    .select({
      userId: entry.userId,
      updatedAt: entry.updatedAt,
      description: entry.description,
      projectId: entry.projectId,
      startedAt: entry.startedAt,
      endedAt: entry.endedAt,
    })
    .from(entry)
    .where(and(eq(entry.id, id), eq(entry.workspaceId, actor.workspaceId)));
  if (row && row.userId !== actor.userId) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Entry not found." });
  }
  return row ?? null;
}

// True when an earlier sync made this entry, also when someone deleted it since. A resent op must not bring it back.
async function wasCreated(actor: Actor, id: string) {
  if (await ownEntry(actor, id)) return true;
  const [row] = await db
    .select({ id: entryChange.id })
    .from(entryChange)
    .where(
      and(
        eq(entryChange.entryId, id),
        eq(entryChange.workspaceId, actor.workspaceId),
      ),
    )
    .limit(1);
  return Boolean(row);
}

// A project can go while the phone is offline. The hours stay: the entry is saved without a project.
async function openProject(actor: Actor, id: string | null) {
  if (!id) return { projectId: null };
  const [row] = await db
    .select({ archivedAt: project.archivedAt })
    .from(project)
    .where(and(eq(project.id, id), eq(project.workspaceId, actor.workspaceId)));
  if (row && !row.archivedAt) return { projectId: id };
  return {
    projectId: null,
    note: "Its project was archived or deleted. The entry is saved without a project.",
  };
}

const conflict = () =>
  new TRPCError({
    code: "CONFLICT",
    message:
      "Someone changed this entry on another device. The phone shows that version now.",
  });

// Someone else changed the entry after the phone got it. `touched` holds the entries this sync
// already changed: their updatedAt moved, so a later op in the same batch is no conflict.
function stale(
  row: { updatedAt: Date },
  op: { id: string; base?: string | null },
  touched: Set<string>,
) {
  return (
    Boolean(op.base) &&
    !touched.has(op.id) &&
    row.updatedAt.toISOString() !== op.base
  );
}

async function applyOp(actor: Actor, op: PhoneOp, touched: Set<string>) {
  let note: string | undefined;
  switch (op.kind) {
    case "start": {
      if (await wasCreated(actor, op.id)) break;
      const open = await openProject(actor, op.projectId);
      note = open.note;
      await startTimer(db, actor, {
        id: op.id,
        at: op.at,
        description: op.description,
        projectId: open.projectId,
      });
      break;
    }
    case "stop":
      await stopTimer(db, actor, { id: op.id, at: op.at });
      break;
    case "create": {
      if (await wasCreated(actor, op.id)) break;
      const open = await openProject(actor, op.projectId);
      note = open.note;
      await createEntry(db, actor, {
        id: op.id,
        description: op.description,
        projectId: open.projectId,
        startedAt: op.startedAt,
        endedAt: op.endedAt,
      });
      break;
    }
    case "update": {
      const row = await ownEntry(actor, op.id);
      if (!row) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "This entry was deleted on another device.",
        });
      }
      // The same edit again: the phone lost the answer to an earlier sync.
      const done =
        (op.description === undefined || op.description === row.description) &&
        (op.projectId === undefined || op.projectId === row.projectId) &&
        (op.startedAt === undefined ||
          op.startedAt.getTime() === row.startedAt.getTime()) &&
        (op.endedAt === undefined ||
          (op.endedAt?.getTime() ?? null) === (row.endedAt?.getTime() ?? null));
      if (done) break;
      if (stale(row, op, touched)) throw conflict();
      let next = op.projectId;
      if (
        next &&
        next !== row.projectId &&
        (await openProject(actor, next)).note
      ) {
        next = undefined;
        note =
          "The new project was archived or deleted. The entry keeps the project it had.";
      }
      await updateEntry(db, actor, op.id, {
        description: op.description,
        projectId: next,
        startedAt: op.startedAt,
        endedAt: op.endedAt,
      });
      break;
    }
    case "delete": {
      const row = await ownEntry(actor, op.id);
      if (!row) break;
      if (stale(row, op, touched)) throw conflict();
      await deleteEntry(db, actor, op.id);
      break;
    }
    case "reply":
      await replyToQuestion(db, actor, op.questionId, op.body, op.id);
      break;
  }
  touched.add(op.id);
  return note;
}

const isDuplicate = (error: unknown) =>
  (error as { cause?: { code?: string } }).cause?.code === "23505";

/**
 * Applies the phone's ops in order. A refused op is reported and skipped; the rest still run.
 * When the server itself fails, it stops there: the phone keeps the ops without a result and sends them again.
 */
export async function applyOps(actor: Actor, raw: unknown[]) {
  const touched = new Set<string>();
  // Entries the server refused to make. Later changes to them get the same reason.
  const refused = new Map<string, string>();
  const results: OpResult[] = [];
  for (const item of raw) {
    const parsed = opSchema.safeParse(item);
    const id =
      typeof (item as { op?: unknown })?.op === "string"
        ? (item as { op: string }).op
        : "";
    if (!parsed.success) {
      results.push({
        op: id,
        ok: false,
        error: "The app sent a broken change.",
      });
      continue;
    }
    const op = parsed.data;
    const reason = refused.get(op.id);
    if (reason) {
      results.push({ op: id, ok: false, error: reason });
      continue;
    }
    try {
      // The same op can arrive twice at once, when the phone gives up on a slow request. The second try finds the entry.
      const note = await applyOp(actor, op, touched).catch((error: unknown) => {
        if (isDuplicate(error)) return applyOp(actor, op, touched);
        throw error;
      });
      results.push({ op: id, ok: true, ...(note ? { note } : {}) });
    } catch (error) {
      if (
        error instanceof TRPCError &&
        error.code !== "INTERNAL_SERVER_ERROR"
      ) {
        results.push({ op: id, ok: false, error: error.message });
        if (op.kind === "start" || op.kind === "create") {
          refused.set(op.id, error.message);
        }
        continue;
      }
      console.error("Phone sync op failed", error);
      break;
    }
  }
  return results;
}

/** Everything the phone shows: its own entries of the kept weeks, projects, recent work and questions. */
export async function phoneState(actor: Actor, from?: string) {
  const zone = actor.timeZone;
  const today = localDate(new Date(), zone);
  const monday = mondayOf(today);
  const kept = addDays(monday, -7 * PHONE_WEEKS);
  const first = from && mondayOf(from) < kept ? mondayOf(from) : kept;
  const end = addDays(monday, 7);
  const [entries, catalog, recent, questions, members] = await Promise.all([
    db
      .select({ ...entryColumns, updatedAt: entry.updatedAt })
      .from(entry)
      .leftJoin(project, eq(project.id, entry.projectId))
      .where(
        and(
          eq(entry.workspaceId, actor.workspaceId),
          eq(entry.userId, actor.userId),
          or(
            and(
              gte(entry.startedAt, startOfDay(first, zone)),
              lt(entry.startedAt, startOfDay(end, zone)),
            ),
            isNull(entry.endedAt),
          ),
        ),
      )
      .orderBy(desc(entry.startedAt)),
    listCatalog(db, actor),
    recentWork(db, actor),
    listQuestions(db, actor, { status: "all" }),
    workspaceMembers(db, actor.workspaceId),
  ]);
  const me = members.find((member) => member.userId === actor.userId);
  return {
    user: {
      id: actor.userId,
      email: me?.email ?? "",
      name: me ? displayName(me) : "",
    },
    isAdmin: actor.isAdmin,
    timeZone: zone,
    today,
    range: { from: first, to: end },
    entries: entries.map((row) => ({
      id: row.id,
      description: row.description,
      projectId: row.projectId,
      startedAt: row.startedAt.toISOString(),
      endedAt: row.endedAt?.toISOString() ?? null,
      locked: row.locked,
      updatedAt: row.updatedAt.toISOString(),
    })),
    projects: catalog.projects.map((item) => ({
      id: item.id,
      name: item.name,
      color: item.color,
      client: item.clientName,
      archived: item.archived,
    })),
    recent,
    // Questions about the person's own hours, and the ones an admin asked.
    questions: questions
      .filter(
        (item) =>
          item.personId === actor.userId || item.askedBy === actor.userId,
      )
      .map((item) => ({
        id: item.id,
        askedBy: item.askedBy,
        personId: item.personId,
        entryId: item.entryId,
        startDate: item.startDate,
        endDate: item.endDate,
        status: item.status,
        unread: item.unread,
        firstMessage: item.firstMessage,
        messages: item.messages,
        activityAt: item.activityAt.toISOString(),
        entryStartedAt: item.entryStartedAt
          ? new Date(item.entryStartedAt).toISOString()
          : null,
      })),
    people: members.map((member) => ({
      id: member.userId,
      name: displayName(member),
    })),
  };
}

export type PhoneState = Awaited<ReturnType<typeof phoneState>>;

export async function syncPhone(
  actor: Actor,
  input: z.infer<typeof syncInput>,
) {
  const results = await applyOps(actor, input.ops);
  if (input.pushToken) await registerDevice(db, actor, input.pushToken);
  return { results, state: await phoneState(actor, input.from) };
}
