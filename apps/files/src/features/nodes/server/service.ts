import type { Access, Actor, Role } from "~/features/nodes/server/access";
import type { NodeKind } from "~/features/nodes/server/schema";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { namesOf } from "~/features/members/server/members";
import { checkName } from "~/features/nodes/file-types";
import {
  accessTo,
  chainOf,
  crumbs,
  idList,
  isUuid,
  requireAccess,
} from "~/features/nodes/server/access";
import { node, share } from "~/features/nodes/server/schema";
import { blobStore } from "~/features/storage/server/blob-store";

export const TRASH_DAYS = 30;

export type NodeRow = {
  id: string;
  kind: NodeKind;
  name: string;
  mime: string;
  size: number;
  updatedAt: Date;
  ownerId: string;
  ownerName: string;
  // The node has a link or people to share with. Only the owner sees this.
  shared: boolean;
};

export type Member = Extract<Actor, { kind: "member" }>;

function bad(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}

export function cleanName(raw: string) {
  const checked = checkName(raw);
  if ("error" in checked) bad(checked.error);
  return checked.name;
}

const columns = {
  id: node.id,
  kind: node.kind,
  name: node.name,
  mime: node.mime,
  size: node.size,
  updatedAt: node.updatedAt,
  ownerId: node.ownerId,
  shared: sql<boolean>`exists (select 1 from files.share s where s.node_id = ${node.id})`,
};

async function withOwners(
  db: DbOrTx,
  rows: Omit<NodeRow, "ownerName">[],
  viewerId: string | null,
): Promise<NodeRow[]> {
  // Link visitors have no account in the workspace, so they see no names.
  const names =
    viewerId === null
      ? new Map<string, string>()
      : await namesOf(
          db,
          rows.map((row) => row.ownerId),
        );
  return rows.map((row) => ({
    ...row,
    ownerName: viewerId === null ? "" : (names.get(row.ownerId) ?? "Someone"),
    shared: row.ownerId === viewerId ? row.shared : false,
  }));
}

const folderOrder = sql`case when ${node.kind} = 'folder' then 0 else 1 end, lower(${node.name}), ${node.createdAt}`;

async function children(db: DbOrTx, parentId: string) {
  return db
    .select(columns)
    .from(node)
    .where(and(eq(node.parentId, parentId), isNull(node.trashedAt)))
    .orderBy(folderOrder);
}

/** The top of a member's own files. */
export async function listMyFiles(db: DbOrTx, actor: Member) {
  const rows = await db
    .select(columns)
    .from(node)
    .where(
      and(
        eq(node.workspaceId, actor.workspaceId),
        eq(node.ownerId, actor.userId),
        isNull(node.parentId),
        isNull(node.trashedAt),
      ),
    )
    .orderBy(folderOrder);
  return withOwners(db, rows, actor.userId);
}

/** A folder the actor can see, with its items and the way up to the actor's top. */
export async function openFolder(db: DbOrTx, actor: Actor, folderId: string) {
  const access = await requireAccess(db, actor, folderId, "view");
  const folder = access.chain[0]!;
  if (folder.kind !== "folder")
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This is not a folder.",
    });
  const rows = await children(db, folderId);
  return {
    folder: { id: folder.id, name: folder.name, ownerId: folder.ownerId },
    role: access.role,
    crumbs: crumbs(access),
    items: await withOwners(
      db,
      rows,
      actor.kind === "member" ? actor.userId : null,
    ),
  };
}

/** One file or folder with the actor's role and the way up. */
export async function getNode(db: DbOrTx, actor: Actor, id: string) {
  const access = await requireAccess(db, actor, id, "view");
  const [row] = await db.select(columns).from(node).where(eq(node.id, id));
  const [item] = await withOwners(
    db,
    [row!],
    actor.kind === "member" ? actor.userId : null,
  );
  return { item: item!, role: access.role, crumbs: crumbs(access) };
}

/** Files and folders that other members shared with this person, newest share first. */
export async function listSharedWithMe(db: DbOrTx, actor: Member) {
  const rows = await db
    .select(columns)
    .from(node)
    .innerJoin(share, eq(share.nodeId, node.id))
    .where(
      and(
        eq(share.userId, actor.userId),
        eq(node.workspaceId, actor.workspaceId),
        isNull(node.trashedAt),
      ),
    )
    .orderBy(sql`${share.createdAt} desc`);
  // A share inside a trashed folder is gone until the owner restores the folder.
  const visible = [];
  const roles: Role[] = [];
  for (const row of rows) {
    const access = await accessTo(db, actor, row.id);
    if (!access) continue;
    visible.push(row);
    roles.push(access.role);
  }
  const named = await withOwners(db, visible, actor.userId);
  return named.map((row, index) => ({ ...row, role: roles[index]! }));
}

/** The person's trash: what they or an editor put there, newest first. */
export async function listTrash(db: DbOrTx, actor: Member) {
  const rows = await db
    .select({ ...columns, trashedAt: node.trashedAt })
    .from(node)
    .where(
      and(
        eq(node.workspaceId, actor.workspaceId),
        eq(node.ownerId, actor.userId),
        sql`${node.trashedAt} is not null`,
      ),
    )
    .orderBy(sql`${node.trashedAt} desc`);
  const named = await withOwners(db, rows, actor.userId);
  return named.map((row, index) => ({
    ...row,
    trashedAt: rows[index]!.trashedAt!,
  }));
}

/** Files and folders whose name has the words, among everything the person can see. */
export async function searchNodes(
  db: DbOrTx,
  actor: Member,
  query: string,
  limit = 50,
) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const match = sql.join(
    words.map(
      (word) =>
        sql`lower(n.name) like ${`%${word.replace(/[\\%_]/g, (c) => `\\${c}`)}%`}`,
    ),
    sql` and `,
  );
  // Own files, plus everything under a node shared with the person.
  const result = await db.execute<{ id: string }>(sql`
    with recursive shared_tree as (
      select n.id from files.node n join files.share s on s.node_id = n.id
      where s.user_id = ${actor.userId} and n.workspace_id = ${actor.workspaceId}
      union
      select c.id from files.node c join shared_tree t on c.parent_id = t.id
    )
    select n.id from files.node n
    where n.workspace_id = ${actor.workspaceId}
      and n.trashed_at is null
      and (n.owner_id = ${actor.userId} or n.id in (select id from shared_tree))
      and ${match}
    order by n.updated_at desc
    limit ${limit * 2}`);
  const found: { id: string; access: Access }[] = [];
  for (const row of result.rows) {
    if (found.length >= limit) break;
    const access = await accessTo(db, actor, row.id);
    if (access) found.push({ id: row.id, access });
  }
  if (found.length === 0) return [];
  const rows = await db
    .select(columns)
    .from(node)
    .where(sql`${node.id} in ${idList(found.map((row) => row.id))}`);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const named = await withOwners(
    db,
    found.map((row) => byId.get(row.id)!),
    actor.userId,
  );
  return named.map((row, index) => ({
    ...row,
    role: found[index]!.access.role,
    path: crumbs(found[index]!.access)
      .map((crumb) => crumb.name)
      .join(" / "),
  }));
}

/** Where a new node goes: the owner and workspace come from the parent folder. */
export async function placeIn(
  db: DbOrTx,
  actor: Actor,
  parentId: string | null,
) {
  if (parentId === null) {
    if (actor.kind !== "member")
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Pick a folder.",
      });
    return {
      parentId: null,
      workspaceId: actor.workspaceId,
      ownerId: actor.userId,
    };
  }
  const access = await requireAccess(db, actor, parentId, "edit");
  const parent = access.chain[0]!;
  if (parent.kind !== "folder") bad("Files go into folders, not into files.");
  return {
    parentId,
    workspaceId: parent.workspaceId,
    ownerId: parent.ownerId,
  };
}

export function actorId(actor: Actor, ownerId: string) {
  // A link visitor has no account. Their changes count as the owner's.
  return actor.kind === "member" ? actor.userId : ownerId;
}

export async function createFolder(
  db: DbOrTx,
  actor: Actor,
  input: { parentId: string | null; name: string },
) {
  const name = cleanName(input.name);
  const place = await placeIn(db, actor, input.parentId);
  const by = actorId(actor, place.ownerId);
  const [created] = await db
    .insert(node)
    .values({ ...place, kind: "folder", name, createdBy: by, updatedBy: by })
    .returning({ id: node.id, name: node.name });
  return created!;
}

/** The folder at `path` under the parent, made where missing. Folder uploads use it. */
export async function ensurePath(
  db: DbOrTx,
  actor: Actor,
  input: { parentId: string | null; path: string[] },
) {
  let parentId = input.parentId;
  const place = await placeIn(db, actor, parentId);
  const by = actorId(actor, place.ownerId);
  for (const segment of input.path) {
    const name = cleanName(segment);
    const [found] = await db
      .select({ id: node.id })
      .from(node)
      .where(
        and(
          eq(node.workspaceId, place.workspaceId),
          eq(node.ownerId, place.ownerId),
          parentId === null
            ? isNull(node.parentId)
            : eq(node.parentId, parentId),
          eq(node.kind, "folder"),
          eq(node.name, name),
          isNull(node.trashedAt),
        ),
      )
      .limit(1);
    if (found) {
      parentId = found.id;
      continue;
    }
    const [created] = await db
      .insert(node)
      .values({
        workspaceId: place.workspaceId,
        ownerId: place.ownerId,
        parentId,
        kind: "folder",
        name,
        createdBy: by,
        updatedBy: by,
      })
      .returning({ id: node.id });
    parentId = created!.id;
  }
  return { folderId: parentId };
}

export async function renameNode(
  db: DbOrTx,
  actor: Actor,
  input: { id: string; name: string },
) {
  const name = cleanName(input.name);
  const access = await requireAccess(db, actor, input.id, "edit");
  await db
    .update(node)
    .set({
      name,
      updatedAt: new Date(),
      updatedBy: actorId(actor, access.chain[0]!.ownerId),
    })
    .where(eq(node.id, input.id));
  return { id: input.id, name };
}

// An editor may change what is inside a shared folder, not the shared folder itself.
function canChangeItself(role: Role, rootIndex: number) {
  return role === "owner" || rootIndex > 0;
}

export async function moveNodes(
  db: DbOrTx,
  actor: Actor,
  input: { ids: string[]; parentId: string | null },
) {
  const place = await placeIn(db, actor, input.parentId);
  const targetChain = input.parentId ? await chainOf(db, input.parentId) : [];
  for (const id of input.ids) {
    const access = await requireAccess(db, actor, id, "edit");
    const moved = access.chain[0]!;
    if (!canChangeItself(access.role, access.rootIndex))
      bad("Only the owner can move a shared folder.");
    if (moved.ownerId !== place.ownerId)
      bad("Files move only within the same person's files.");
    if (targetChain.some((row) => row.id === id))
      bad("A folder cannot go into itself.");
    await db
      .update(node)
      .set({
        parentId: place.parentId,
        updatedAt: new Date(),
        updatedBy: actorId(actor, moved.ownerId),
      })
      .where(eq(node.id, id));
  }
  return { moved: input.ids.length };
}

export async function trashNodes(
  db: DbOrTx,
  actor: Actor,
  input: { ids: string[] },
) {
  for (const id of input.ids) {
    const access = await requireAccess(db, actor, id, "edit");
    if (!canChangeItself(access.role, access.rootIndex))
      bad("Only the owner can delete a shared folder.");
  }
  if (input.ids.length > 0)
    await db
      .update(node)
      .set({ trashedAt: new Date() })
      .where(sql`${node.id} in ${idList(input.ids)}`);
  return { trashed: input.ids.length };
}

async function ownTrashed(db: DbOrTx, actor: Member, ids: string[]) {
  const valid = ids.filter(isUuid);
  if (valid.length === 0) return [];
  return db
    .select({ id: node.id, parentId: node.parentId })
    .from(node)
    .where(
      and(
        sql`${node.id} in ${idList(valid)}`,
        eq(node.ownerId, actor.userId),
        eq(node.workspaceId, actor.workspaceId),
        sql`${node.trashedAt} is not null`,
      ),
    );
}

/** Puts nodes back. A node whose folder is gone or in the trash goes to the top of My files. */
export async function restoreNodes(
  db: DbOrTx,
  actor: Member,
  input: { ids: string[] },
) {
  const rows = await ownTrashed(db, actor, input.ids);
  for (const row of rows) {
    let parentId = row.parentId;
    if (parentId) {
      const chain = await chainOf(db, parentId);
      if (chain.some((item) => item.trashed)) parentId = null;
    }
    await db
      .update(node)
      .set({ trashedAt: null, parentId })
      .where(eq(node.id, row.id));
  }
  return { restored: rows.length };
}

/** Deletes nodes and everything in them, rows first, then the stored files. */
export async function destroy(db: DbOrTx, ids: string[]) {
  if (ids.length === 0) return 0;
  const result = await db.execute<{ blob_key: string | null }>(sql`
    with recursive tree as (
      select id, blob_key from files.node where id in ${idList(ids)}
      union all
      select n.id, n.blob_key from files.node n join tree t on n.parent_id = t.id
    )
    select blob_key from tree`);
  await db.delete(node).where(sql`${node.id} in ${idList(ids)}`);
  const store = blobStore();
  for (const row of result.rows) {
    if (!row.blob_key) continue;
    // The rows are gone, so a failed delete only leaves an orphan object.
    await store
      .remove(row.blob_key)
      .catch((error: unknown) =>
        console.error(`Could not delete ${row.blob_key}`, error),
      );
  }
  return result.rows.length;
}

export async function deleteForever(
  db: DbOrTx,
  actor: Member,
  input: { ids: string[] },
) {
  const rows = await ownTrashed(db, actor, input.ids);
  await destroy(
    db,
    rows.map((row) => row.id),
  );
  return { deleted: rows.length };
}

export async function emptyTrash(db: DbOrTx, actor: Member) {
  const rows = await db
    .select({ id: node.id })
    .from(node)
    .where(
      and(
        eq(node.ownerId, actor.userId),
        eq(node.workspaceId, actor.workspaceId),
        sql`${node.trashedAt} is not null`,
      ),
    );
  await destroy(
    db,
    rows.map((row) => row.id),
  );
  return { deleted: rows.length };
}

/** Deletes what has been in the trash for over TRASH_DAYS days. A server plugin runs it hourly. */
export async function purgeOldTrash(db: DbOrTx, now = new Date()) {
  const cutoff = new Date(now.getTime() - TRASH_DAYS * 24 * 60 * 60 * 1000);
  const rows = await db
    .select({ id: node.id })
    .from(node)
    .where(sql`${node.trashedAt} < ${cutoff}`);
  return destroy(
    db,
    rows.map((row) => row.id),
  );
}
