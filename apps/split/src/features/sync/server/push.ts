import type { Actor } from "~/features/groups/server/service";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, lt, sql } from "drizzle-orm";
import { z } from "zod/v4";
import { entryInput, entryRef } from "~/features/entries/server/inputs";
import { entry } from "~/features/entries/server/schema";
import {
  deleteEntry,
  restoreEntry,
  saveEntry,
} from "~/features/entries/server/service";
import {
  groupCreateInput,
  groupRef,
  groupUpdateInput,
  personAddInput,
  personRef,
  personUpdateInput,
} from "~/features/groups/server/inputs";
import {
  addPerson,
  createGroup,
  MAX_PEOPLE,
  deleteGroup,
  removePerson,
  updateGroup,
  updatePerson,
} from "~/features/groups/server/service";
import { pushed, removed } from "~/features/sync/server/schema";

export const MAX_PUSH = 100;
const KEEP_DAYS = 30;

const write = <Op extends string, Input extends z.ZodType>(
  op: Op,
  input: Input,
) => z.object({ id: z.uuid(), op: z.literal(op), input });

// New groups, people and entries carry ids the app made, so later writes in the queue can name them.
export const mutationInput = z.discriminatedUnion("op", [
  write(
    "group.create",
    groupCreateInput.extend({
      id: z.uuid(),
      people: groupCreateInput.shape.people.element
        .extend({ id: z.uuid() })
        .array()
        .max(MAX_PEOPLE),
    }),
  ),
  write("group.update", groupUpdateInput),
  write("group.delete", groupRef),
  write("person.add", personAddInput.extend({ id: z.uuid() })),
  write("person.update", personUpdateInput),
  write("person.remove", personRef),
  // Saves the entry with this id: makes it when it is new, else edits it.
  write(
    "entry.save",
    entryInput.omit({ entryId: true }).extend({ id: z.uuid() }),
  ),
  write("entry.delete", entryRef),
  write("entry.restore", entryRef),
]);

export const pushInput = z.object({
  // One id per app install. Writes from the same device never conflict with each other.
  clientId: z.string().regex(/^[\w-]{8,64}$/),
  mutations: z.array(mutationInput).max(MAX_PUSH),
});

export type Mutation = z.infer<typeof mutationInput>;

type Stored =
  | { status: "ok"; value?: unknown }
  | { status: "conflict" | "rejected"; message: string };

export type PushResult = Stored & { id: string };

// Errors that a retry cannot fix. The app shows the message and drops the write from its queue.
const FINAL = new Set(["BAD_REQUEST", "NOT_FOUND", "FORBIDDEN", "CONFLICT"]);

async function saveById(
  tx: DbOrTx,
  actor: Actor,
  input: Extract<Mutation, { op: "entry.save" }>["input"],
) {
  const { id, ...rest } = input;
  const [found] = await tx
    .select({ groupId: entry.groupId })
    .from(entry)
    .where(eq(entry.id, id));
  if (found) {
    if (found.groupId !== input.groupId)
      throw new TRPCError({ code: "NOT_FOUND", message: "Entry not found." });
    return saveEntry(tx, actor, { ...rest, entryId: id });
  }
  const [gone] = await tx
    .select({ id: removed.id })
    .from(removed)
    .where(and(eq(removed.kind, "entry"), eq(removed.id, id)));
  if (gone)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This entry was removed for good.",
    });
  return saveEntry(tx, actor, { ...rest, id });
}

function apply(tx: DbOrTx, actor: Actor, m: Mutation): Promise<unknown> {
  switch (m.op) {
    case "group.create":
      return createGroup(tx, actor, m.input);
    case "group.update":
      return updateGroup(tx, actor, m.input.groupId, m.input);
    case "group.delete":
      return deleteGroup(tx, actor, m.input.groupId);
    case "person.add":
      return addPerson(tx, actor, m.input.groupId, m.input);
    case "person.update":
      return updatePerson(tx, actor, m.input.personId, m.input);
    case "person.remove":
      return removePerson(tx, actor, m.input.personId);
    case "entry.save":
      return saveById(tx, actor, m.input);
    case "entry.delete":
      return deleteEntry(tx, actor, m.input.entryId, m.input.baseRevision);
    case "entry.restore":
      return restoreEntry(tx, actor, m.input.entryId, m.input.baseRevision);
  }
}

async function storedResult(
  db: DbOrTx,
  actor: Actor,
  clientId: string,
  id: string,
) {
  const [row] = await db
    .select({ result: pushed.result })
    .from(pushed)
    .where(
      and(
        eq(pushed.workspaceId, actor.workspaceId),
        eq(pushed.clientId, clientId),
        eq(pushed.id, id),
      ),
    );
  return row ? (row.result as Stored) : null;
}

const isUniqueViolation = (error: unknown) =>
  (error as { code?: unknown; cause?: { code?: unknown } }).code === "23505" ||
  (error as { cause?: { code?: unknown } }).cause?.code === "23505";

async function pushOne(
  db: Db,
  actor: Actor,
  clientId: string,
  m: Mutation,
): Promise<Stored> {
  const before = await storedResult(db, actor, clientId, m.id);
  if (before) return before;
  const record = { workspaceId: actor.workspaceId, clientId, id: m.id };
  try {
    return await db.transaction(async (tx) => {
      const value = await apply(tx, actor, m);
      const result: Stored =
        value === undefined ? { status: "ok" } : { status: "ok", value };
      await tx.insert(pushed).values({ ...record, result });
      return result;
    });
  } catch (error) {
    // The same write came twice at once. The first one saved it and its result.
    if (isUniqueViolation(error)) {
      const again = await storedResult(db, actor, clientId, m.id);
      if (again) return again;
    }
    if (!(error instanceof TRPCError) || !FINAL.has(error.code)) throw error;
    const result: Stored = {
      status: error.code === "CONFLICT" ? "conflict" : "rejected",
      message: error.message,
    };
    await db
      .insert(pushed)
      .values({ ...record, result })
      .onConflictDoNothing();
    return result;
  }
}

/**
 * Applies the app's queued writes in order. Each one runs in its own transaction and keeps its result,
 * so a push sent again after a lost answer changes nothing. A refused write does not stop the rest.
 */
export async function push(
  db: Db,
  actor: Actor,
  input: z.infer<typeof pushInput>,
) {
  const device = { ...actor, clientId: input.clientId };
  const results: PushResult[] = [];
  for (const m of input.mutations) {
    results.push({
      id: m.id,
      ...(await pushOne(db, device, input.clientId, m)),
    });
  }
  await db
    .delete(pushed)
    .where(
      lt(pushed.createdAt, sql`now() - make_interval(days => ${KEEP_DAYS})`),
    );
  return { results };
}
