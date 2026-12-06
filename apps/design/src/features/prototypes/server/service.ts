import { randomBytes } from "node:crypto";
import type { Access, ShareAccess } from "~/features/prototypes/prototypes";
import type { DbOrTx } from "~/platform/db";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { publishVersion } from "~/features/live/server/live-bus";
import { MAX_OPTIONS, nextOptionName } from "~/features/prototypes/prototypes";
import {
  guest,
  option,
  prototype,
  share,
} from "~/features/prototypes/server/schema";

// Who asks. A signed-out visitor of a share link has no user id.
export interface Viewer {
  userId: string;
  workspaceId: string | null;
}

// Who changed an option: the person, and the agent when it came over MCP.
export interface Author {
  userId: string;
  via?: string;
}

export type PrototypeRow = typeof prototype.$inferSelect;

const optionSummary = {
  id: option.id,
  prototypeId: option.prototypeId,
  name: option.name,
  note: option.note,
  position: option.position,
  version: option.version,
  updatedVia: option.updatedVia,
  updatedAt: option.updatedAt,
};

// Bumps the prototype version in the same transaction as the change, then tells open pages.
async function touch(db: DbOrTx, prototypeId: string) {
  const [row] = await db
    .update(prototype)
    .set({
      version: sql`${prototype.version} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(prototype.id, prototypeId))
    .returning({ version: prototype.version });
  return row?.version ?? 0;
}

async function inTransaction<T>(
  db: DbOrTx,
  prototypeId: string,
  work: (tx: DbOrTx) => Promise<T>,
) {
  const { result, version } = await db.transaction(async (tx) => {
    const result = await work(tx);
    return { result, version: await touch(tx, prototypeId) };
  });
  publishVersion(prototypeId, version);
  return result;
}

export async function accessTo(
  db: DbOrTx,
  prototypeId: string,
  viewer: Viewer,
): Promise<{ prototype: PrototypeRow; access: Access } | null> {
  const [found] = await db
    .select()
    .from(prototype)
    .where(eq(prototype.id, prototypeId));
  if (!found) return null;
  if (found.workspaceId === viewer.workspaceId)
    return { prototype: found, access: "owner" };
  const [invited] = await db
    .select({ access: guest.access })
    .from(guest)
    .where(
      and(eq(guest.prototypeId, prototypeId), eq(guest.userId, viewer.userId)),
    );
  return invited ? { prototype: found, access: invited.access } : null;
}

export async function optionAccess(
  db: DbOrTx,
  optionId: string,
  viewer: Viewer,
) {
  const [found] = await db
    .select({ prototypeId: option.prototypeId })
    .from(option)
    .where(eq(option.id, optionId));
  if (!found) return null;
  return accessTo(db, found.prototypeId, viewer);
}

export async function optionsOf(db: DbOrTx, prototypeIds: string[]) {
  if (prototypeIds.length === 0) return [];
  return db
    .select(optionSummary)
    .from(option)
    .where(inArray(option.prototypeId, prototypeIds))
    .orderBy(asc(option.position), asc(option.createdAt));
}

// The workspace's prototypes and the ones shared with this person, newest change first.
export async function listPrototypes(db: DbOrTx, viewer: Viewer) {
  const own = viewer.workspaceId
    ? await db
        .select()
        .from(prototype)
        .where(eq(prototype.workspaceId, viewer.workspaceId))
        .orderBy(desc(prototype.updatedAt))
    : [];
  const sharedRows = await db
    .select({ prototype, access: guest.access })
    .from(guest)
    .innerJoin(prototype, eq(prototype.id, guest.prototypeId))
    .where(eq(guest.userId, viewer.userId))
    .orderBy(desc(prototype.updatedAt));
  const shared = sharedRows.filter(
    (row) => row.prototype.workspaceId !== viewer.workspaceId,
  );
  const options = await optionsOf(db, [
    ...own.map((row) => row.id),
    ...shared.map((row) => row.prototype.id),
  ]);
  const withOptions = (row: PrototypeRow, access: Access) => ({
    ...row,
    access,
    options: options.filter((item) => item.prototypeId === row.id),
  });
  return {
    own: own.map((row) => withOptions(row, "owner")),
    shared: shared.map((row) => withOptions(row.prototype, row.access)),
  };
}

export async function createPrototype(
  db: DbOrTx,
  input: { title: string; brief: string },
  userId: string,
  workspaceId: string,
) {
  const [row] = await db
    .insert(prototype)
    .values({ ...input, workspaceId, createdBy: userId })
    .returning();
  return row!;
}

export async function updatePrototype(
  db: DbOrTx,
  prototypeId: string,
  input: { title?: string; brief?: string },
) {
  const changes = Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined),
  );
  return inTransaction(db, prototypeId, async (tx) => {
    if (Object.keys(changes).length > 0)
      await tx
        .update(prototype)
        .set(changes)
        .where(eq(prototype.id, prototypeId));
  });
}

export async function deletePrototype(db: DbOrTx, prototypeId: string) {
  await db.delete(prototype).where(eq(prototype.id, prototypeId));
}

export async function getOption(db: DbOrTx, optionId: string) {
  const [row] = await db.select().from(option).where(eq(option.id, optionId));
  return row ?? null;
}

export async function addOptions(
  db: DbOrTx,
  prototypeId: string,
  items: { name?: string; note?: string; html: string }[],
  author: Author,
) {
  return inTransaction(db, prototypeId, async (tx) => {
    const existing = await tx
      .select({ name: option.name, position: option.position })
      .from(option)
      .where(eq(option.prototypeId, prototypeId));
    if (existing.length + items.length > MAX_OPTIONS)
      return {
        ok: false as const,
        error: `A prototype holds at most ${MAX_OPTIONS} options. Delete some first.`,
      };
    const taken = existing.map((row) => row.name);
    let position = Math.max(-1, ...existing.map((row) => row.position));
    const values = items.map((item) => {
      const name = item.name?.trim() || nextOptionName(taken);
      taken.push(name);
      position += 1;
      return {
        prototypeId,
        name,
        note: item.note ?? "",
        html: item.html,
        position,
        updatedBy: author.userId,
        updatedVia: author.via ?? null,
      };
    });
    const rows = await tx
      .insert(option)
      .values(values)
      .returning(optionSummary);
    return { ok: true as const, options: rows };
  });
}

// Saves one option. With a baseVersion the save fails when someone else saved in between.
export async function saveOption(
  db: DbOrTx,
  optionId: string,
  input: {
    html?: string;
    name?: string;
    note?: string;
    baseVersion?: number;
  },
  author: Author,
) {
  const current = await getOption(db, optionId);
  if (!current) return { ok: false as const, reason: "missing" as const };
  return inTransaction(db, current.prototypeId, async (tx) => {
    const conditions = [eq(option.id, optionId)];
    if (input.baseVersion !== undefined)
      conditions.push(eq(option.version, input.baseVersion));
    const [row] = await tx
      .update(option)
      .set({
        ...(input.html !== undefined ? { html: input.html } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
        version: sql`${option.version} + 1`,
        updatedBy: author.userId,
        updatedVia: author.via ?? null,
        updatedAt: new Date(),
      })
      .where(and(...conditions))
      .returning({ version: option.version });
    if (!row) return { ok: false as const, reason: "conflict" as const };
    return { ok: true as const, version: row.version };
  });
}

export async function duplicateOption(
  db: DbOrTx,
  optionId: string,
  author: Author,
) {
  const source = await getOption(db, optionId);
  if (!source) return null;
  const result = await addOptions(
    db,
    source.prototypeId,
    [{ html: source.html, note: `Copy of ${source.name}` }],
    author,
  );
  return result.ok ? result.options[0]! : null;
}

export async function deleteOption(db: DbOrTx, optionId: string) {
  const current = await getOption(db, optionId);
  if (!current) return;
  await inTransaction(db, current.prototypeId, (tx) =>
    tx.delete(option).where(eq(option.id, optionId)),
  );
}

export async function sharesOf(db: DbOrTx, prototypeId: string) {
  const rows = await db
    .select({ token: share.token, access: share.access })
    .from(share)
    .where(eq(share.prototypeId, prototypeId));
  return {
    view: rows.find((row) => row.access === "view")?.token ?? null,
    edit: rows.find((row) => row.access === "edit")?.token ?? null,
  };
}

// Turns a link on or off. Off kills the link for good and removes the people who came in with it.
export async function setShare(
  db: DbOrTx,
  prototypeId: string,
  access: ShareAccess,
  on: boolean,
  userId: string,
) {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ token: share.token })
      .from(share)
      .where(and(eq(share.prototypeId, prototypeId), eq(share.access, access)));
    if (on && !existing) {
      await tx.insert(share).values({
        token: randomBytes(18).toString("base64url"),
        prototypeId,
        access,
        createdBy: userId,
      });
    }
    if (!on && existing) {
      await tx.delete(share).where(eq(share.token, existing.token));
      await tx
        .delete(guest)
        .where(
          and(eq(guest.prototypeId, prototypeId), eq(guest.access, access)),
        );
    }
  });
  return sharesOf(db, prototypeId);
}

export async function shareByToken(db: DbOrTx, token: string) {
  const [row] = await db
    .select({ prototype, access: share.access })
    .from(share)
    .innerJoin(prototype, eq(prototype.id, share.prototypeId))
    .where(eq(share.token, token));
  return row ?? null;
}

// A signed-in person opened a share link. They keep the best access any link gave them.
export async function joinByToken(db: DbOrTx, token: string, viewer: Viewer) {
  const found = await shareByToken(db, token);
  if (!found) return null;
  const prototypeId = found.prototype.id;
  if (found.prototype.workspaceId === viewer.workspaceId)
    return { prototypeId, access: "owner" as const };
  await db
    .insert(guest)
    .values({ prototypeId, userId: viewer.userId, access: found.access })
    .onConflictDoUpdate({
      target: [guest.prototypeId, guest.userId],
      set: {
        access: sql`case when ${guest.access} = 'edit' then 'edit' else excluded.access end`,
      },
    });
  const now = await accessTo(db, prototypeId, viewer);
  return { prototypeId, access: now?.access ?? found.access };
}

export async function leavePrototype(
  db: DbOrTx,
  prototypeId: string,
  userId: string,
) {
  await db
    .delete(guest)
    .where(and(eq(guest.prototypeId, prototypeId), eq(guest.userId, userId)));
}

// "Make a copy": the prototype and all its options land in the person's own workspace.
export async function copyPrototype(
  db: DbOrTx,
  prototypeId: string,
  userId: string,
  workspaceId: string,
) {
  return db.transaction(async (tx) => {
    const [source] = await tx
      .select()
      .from(prototype)
      .where(eq(prototype.id, prototypeId));
    if (!source) return null;
    const created = await createPrototype(
      tx,
      { title: source.title, brief: source.brief },
      userId,
      workspaceId,
    );
    const options = await tx
      .select()
      .from(option)
      .where(eq(option.prototypeId, prototypeId))
      .orderBy(asc(option.position));
    if (options.length > 0) {
      await tx.insert(option).values(
        options.map((item) => ({
          prototypeId: created.id,
          name: item.name,
          note: item.note,
          html: item.html,
          position: item.position,
          updatedBy: userId,
        })),
      );
    }
    return created;
  });
}
