import type { NodeKind } from "~/features/nodes/server/schema";
import type { Member } from "~/features/nodes/server/service";
import type { DbOrTx } from "~/platform/db";
import { and, asc, eq, isNull } from "drizzle-orm";
import { accessTo } from "~/features/nodes/server/access";
import { node, share } from "~/features/nodes/server/schema";

// The WebDAV root has two folders. Neither exists in the database.
export const MY_FILES = "My files";
export const SHARED = "Shared with me";

export type Area = "mine" | "shared";

export type Entry = {
  id: string;
  kind: NodeKind;
  // The name in WebDAV paths. Equal to `name` unless a sibling has the same name.
  davName: string;
  name: string;
  mime: string;
  size: number;
  blobKey: string | null;
  createdAt: Date;
  updatedAt: Date;
};

// A folder that holds entries. `id` null: the top of the area.
export type Parent = { area: Area; id: string | null };

export type Target =
  | { kind: "root" }
  | { kind: "top"; area: Area }
  | { kind: "node"; entry: Entry; parent: Parent }
  | { kind: "missing"; parent: Parent; name: string };

const columns = {
  id: node.id,
  kind: node.kind,
  name: node.name,
  mime: node.mime,
  size: node.size,
  blobKey: node.blobKey,
  createdAt: node.createdAt,
  updatedAt: node.updatedAt,
};

/** `report (2).pdf` for the second `report.pdf`. */
function numbered(name: string, n: number) {
  const dot = name.lastIndexOf(".");
  return dot > 0
    ? `${name.slice(0, dot)} (${n})${name.slice(dot)}`
    : `${name} (${n})`;
}

/**
 * Files allows siblings with the same name, WebDAV paths do not. The oldest keeps its name, the
 * others get a number. The order is by creation, so a name stays the same while the folder changes.
 */
export function uniqueNames<T extends { name: string }>(
  rows: T[],
): (T & { davName: string })[] {
  const taken = new Set(rows.map((row) => row.name));
  const used = new Set<string>();
  return rows.map((row) => {
    let davName = row.name;
    if (used.has(davName)) {
      let n = 2;
      while (
        taken.has(numbered(row.name, n)) ||
        used.has(numbered(row.name, n))
      )
        n += 1;
      davName = numbered(row.name, n);
    }
    used.add(davName);
    return { ...row, davName };
  });
}

/** The items of a folder, oldest first, with their WebDAV names. */
export async function listParent(
  db: DbOrTx,
  actor: Member,
  parent: Parent,
): Promise<Entry[]> {
  if (parent.id !== null) {
    const rows = await db
      .select(columns)
      .from(node)
      .where(and(eq(node.parentId, parent.id), isNull(node.trashedAt)))
      .orderBy(asc(node.createdAt), asc(node.id));
    return uniqueNames(rows);
  }
  if (parent.area === "mine") {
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
      .orderBy(asc(node.createdAt), asc(node.id));
    return uniqueNames(rows);
  }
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
    .orderBy(asc(share.createdAt), asc(node.id));
  // A share inside a trashed folder is gone until the owner restores the folder.
  const visible = [];
  for (const row of rows) {
    if (await accessTo(db, actor, row.id)) visible.push(row);
  }
  return uniqueNames(visible);
}

/**
 * What a WebDAV path points at. Null when a folder on the way is missing or is a file.
 * The walk only goes through items the actor can see, so a found entry is visible to the actor.
 */
export async function resolve(
  db: DbOrTx,
  actor: Member,
  segments: string[],
): Promise<Target | null> {
  if (segments.length === 0) return { kind: "root" };
  const area: Area | null =
    segments[0] === MY_FILES
      ? "mine"
      : segments[0] === SHARED
        ? "shared"
        : null;
  if (!area) return null;
  if (segments.length === 1) return { kind: "top", area };
  let parent: Parent = { area, id: null };
  for (let i = 1; i < segments.length; i++) {
    const name = segments[i]!;
    const found = (await listParent(db, actor, parent)).find(
      (entry) => entry.davName === name,
    );
    const last = i === segments.length - 1;
    if (last)
      return found
        ? { kind: "node", entry: found, parent }
        : { kind: "missing", parent, name };
    if (!found || found.kind !== "folder") return null;
    parent = { area, id: found.id };
  }
  return null;
}
