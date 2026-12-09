import { randomBytes } from "node:crypto";
import type { Access, ShareAccess } from "~/features/prototypes/prototypes";
import type { DbOrTx } from "~/platform/db";
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { publishVersion } from "~/features/live/server/live-bus";
import {
  component,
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

// Who changed a screen: the person, and the agent when it came over MCP.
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
  section: option.section,
  width: option.width,
  height: option.height,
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

export async function screenAccess(
  db: DbOrTx,
  screenId: string,
  viewer: Viewer,
) {
  const [found] = await db
    .select({ prototypeId: option.prototypeId })
    .from(option)
    .where(eq(option.id, screenId));
  if (!found) return null;
  return accessTo(db, found.prototypeId, viewer);
}

export async function screensOf(db: DbOrTx, prototypeIds: string[]) {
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
  const screens = await screensOf(db, [
    ...own.map((row) => row.id),
    ...shared.map((row) => row.prototype.id),
  ]);
  const withScreens = (row: PrototypeRow, access: Access) => ({
    ...row,
    access,
    screens: screens.filter((item) => item.prototypeId === row.id),
  });
  return {
    own: own.map((row) => withScreens(row, "owner")),
    shared: shared.map((row) => withScreens(row.prototype, row.access)),
  };
}

export async function createPrototype(
  db: DbOrTx,
  input: { title: string; brief: string; styles?: string },
  userId: string,
  workspaceId: string,
) {
  const [row] = await db
    .insert(prototype)
    .values({ ...input, workspaceId, createdBy: userId })
    .returning();
  return row!;
}

export async function deletePrototype(db: DbOrTx, prototypeId: string) {
  await db.delete(prototype).where(eq(prototype.id, prototypeId));
}

export async function getScreen(db: DbOrTx, screenId: string) {
  const [row] = await db.select().from(option).where(eq(option.id, screenId));
  return row ?? null;
}

export async function componentsOf(db: DbOrTx, prototypeId: string) {
  return db
    .select({ name: component.name, code: component.code })
    .from(component)
    .where(eq(component.prototypeId, prototypeId))
    .orderBy(asc(component.name));
}

// Everything an agent needs to keep working on a board locally, in one read.
export async function getBoard(db: DbOrTx, prototypeId: string) {
  const [screens, components] = await Promise.all([
    db
      .select()
      .from(option)
      .where(eq(option.prototypeId, prototypeId))
      .orderBy(asc(option.position), asc(option.createdAt)),
    componentsOf(db, prototypeId),
  ]);
  return { screens, components };
}

export interface BoardPush {
  title?: string;
  brief?: string;
  styles?: string;
  components?: { name: string; code: string }[];
  removeComponents?: string[];
  screens?: {
    name: string;
    code: string;
    note?: string;
    section?: string;
    width?: number;
    height?: number | null;
  }[];
  removeScreens?: string[];
  screenOrder?: string[];
}

// One push from an agent: all changes to a board in one transaction and one live update.
export async function applyPush(
  db: DbOrTx,
  prototypeId: string,
  push: BoardPush,
  author: Author,
) {
  return inTransaction(db, prototypeId, async (tx) => {
    const now = new Date();
    const touchesComponents =
      push.styles !== undefined ||
      (push.components?.length ?? 0) > 0 ||
      (push.removeComponents?.length ?? 0) > 0;
    const boardChanges = {
      ...(push.title !== undefined ? { title: push.title } : {}),
      ...(push.brief !== undefined ? { brief: push.brief } : {}),
      ...(push.styles !== undefined ? { styles: push.styles } : {}),
      ...(touchesComponents
        ? { componentsVersion: sql`${prototype.componentsVersion} + 1` }
        : {}),
    };
    if (Object.keys(boardChanges).length > 0)
      await tx
        .update(prototype)
        .set(boardChanges)
        .where(eq(prototype.id, prototypeId));

    if (push.removeComponents?.length)
      await tx
        .delete(component)
        .where(
          and(
            eq(component.prototypeId, prototypeId),
            inArray(component.name, push.removeComponents),
          ),
        );
    for (const item of push.components ?? [])
      await tx
        .insert(component)
        .values({ prototypeId, name: item.name, code: item.code })
        .onConflictDoUpdate({
          target: [component.prototypeId, component.name],
          set: { code: item.code, updatedAt: now },
        });

    if (push.removeScreens?.length)
      await tx
        .delete(option)
        .where(
          and(
            eq(option.prototypeId, prototypeId),
            inArray(option.name, push.removeScreens),
          ),
        );
    const existing = await tx
      .select({ id: option.id, name: option.name, position: option.position })
      .from(option)
      .where(eq(option.prototypeId, prototypeId));
    const byName = new Map(existing.map((row) => [row.name, row]));
    let position = Math.max(-1, ...existing.map((row) => row.position));
    for (const item of push.screens ?? []) {
      const fields = {
        code: item.code,
        ...(item.note !== undefined ? { note: item.note } : {}),
        ...(item.section !== undefined ? { section: item.section } : {}),
        ...(item.width !== undefined ? { width: item.width } : {}),
        ...(item.height !== undefined ? { height: item.height } : {}),
        updatedBy: author.userId,
        updatedVia: author.via ?? null,
        updatedAt: now,
      };
      const found = byName.get(item.name);
      if (found) {
        await tx
          .update(option)
          .set({ ...fields, version: sql`${option.version} + 1` })
          .where(eq(option.id, found.id));
      } else {
        position += 1;
        const [created] = await tx
          .insert(option)
          .values({ prototypeId, name: item.name, position, ...fields })
          .returning({
            id: option.id,
            name: option.name,
            position: option.position,
          });
        byName.set(item.name, created!);
      }
    }
    if (push.screenOrder?.length) {
      const order = [
        ...push.screenOrder.filter((name) => byName.has(name)),
        ...[...byName.keys()]
          .filter((name) => !push.screenOrder!.includes(name))
          .sort((a, b) => byName.get(a)!.position - byName.get(b)!.position),
      ];
      for (const [index, name] of order.entries())
        await tx
          .update(option)
          .set({ position: index })
          .where(eq(option.id, byName.get(name)!.id));
    }
  });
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
      { title: source.title, brief: source.brief, styles: source.styles },
      userId,
      workspaceId,
    );
    const components = await componentsOf(tx, prototypeId);
    if (components.length > 0)
      await tx
        .insert(component)
        .values(
          components.map((item) => ({ ...item, prototypeId: created.id })),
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
          code: item.code,
          section: item.section,
          width: item.width,
          height: item.height,
          position: item.position,
          updatedBy: userId,
        })),
      );
    }
    return created;
  });
}

// Board counts per workspace for the workspace switcher.
export async function boardCounts(db: DbOrTx, workspaceIds: string[]) {
  if (workspaceIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ workspaceId: prototype.workspaceId, boards: count() })
    .from(prototype)
    .where(inArray(prototype.workspaceId, workspaceIds))
    .groupBy(prototype.workspaceId);
  return new Map(rows.map((row) => [row.workspaceId, row.boards]));
}
