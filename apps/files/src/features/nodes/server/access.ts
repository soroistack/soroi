import type { NodeKind, ShareRole } from "~/features/nodes/server/schema";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";

// Who acts: a signed-in member of a workspace, or a visitor with a share link.
export type Actor =
  | { kind: "member"; userId: string; workspaceId: string }
  | { kind: "link"; token: string };

export type Role = ShareRole | "owner";

const RANK: Record<Role, number> = { view: 1, edit: 2, owner: 3 };

export function atLeast(role: Role, wanted: Role) {
  return RANK[role] >= RANK[wanted];
}

export type ChainNode = {
  id: string;
  parentId: string | null;
  ownerId: string;
  workspaceId: string;
  kind: NodeKind;
  name: string;
  trashed: boolean;
};

export type Access = {
  role: Role;
  // The node first, then its folders up to the top of the owner's files.
  chain: ChainNode[];
  // The top folder the actor reaches: the owner's top, or the shared node.
  rootIndex: number;
};

/** The node and its folders, nearest first. Empty when the id is unknown. */
export async function chainOf(db: DbOrTx, id: string): Promise<ChainNode[]> {
  const result = await db.execute<{
    id: string;
    parent_id: string | null;
    owner_id: string;
    workspace_id: string;
    kind: NodeKind;
    name: string;
    trashed: boolean;
  }>(sql`
    with recursive up as (
      select id, parent_id, owner_id, workspace_id, kind, name, trashed_at is not null as trashed, 0 as depth
      from files.node where id = ${id}
      union all
      select n.id, n.parent_id, n.owner_id, n.workspace_id, n.kind, n.name, n.trashed_at is not null, up.depth + 1
      from files.node n join up on n.id = up.parent_id
      where up.depth < 200
    )
    select * from up order by depth`);
  return result.rows.map((row) => ({
    id: row.id,
    parentId: row.parent_id,
    ownerId: row.owner_id,
    workspaceId: row.workspace_id,
    kind: row.kind,
    name: row.name,
    trashed: row.trashed,
  }));
}

/** `(id1, id2, …)` for an `in` filter. */
export function idList(ids: string[]) {
  return sql`(${sql.join(
    ids.map((value) => sql`${value}`),
    sql`, `,
  )})`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string) {
  return UUID.test(value);
}

/**
 * What the actor may do with a node, or null when the actor may not see it. Nothing in the trash
 * is reachable here: the trash has its own owner-only calls.
 */
export async function accessTo(
  db: DbOrTx,
  actor: Actor,
  id: string,
): Promise<Access | null> {
  if (!isUuid(id)) return null;
  const chain = await chainOf(db, id);
  if (chain.length === 0 || chain.some((row) => row.trashed)) return null;
  const top = chain.length - 1;
  const ids = chain.map((row) => row.id);

  if (actor.kind === "member") {
    if (chain[0]!.workspaceId !== actor.workspaceId) return null;
    if (chain[0]!.ownerId === actor.userId)
      return { role: "owner", chain, rootIndex: top };
    const shares = await db.execute<{ node_id: string; role: ShareRole }>(sql`
      select node_id, role from files.share
      where user_id = ${actor.userId} and node_id in ${idList(ids)}`);
    if (shares.rows.length === 0) return null;
    let role: Role = "view";
    let rootIndex = 0;
    for (const row of shares.rows) {
      if (atLeast(row.role, role)) role = row.role;
      rootIndex = Math.max(rootIndex, ids.indexOf(row.node_id));
    }
    return { role, chain, rootIndex };
  }

  const link = await db.execute<{ node_id: string; role: ShareRole }>(sql`
    select node_id, role from files.share where token = ${actor.token}`);
  const row = link.rows[0];
  const index = row ? ids.indexOf(row.node_id) : -1;
  if (!row || index < 0) return null;
  return { role: row.role, chain, rootIndex: index };
}

/** The node's access, or a NOT_FOUND / FORBIDDEN error with a text for people. */
export async function requireAccess(
  db: DbOrTx,
  actor: Actor,
  id: string,
  wanted: Role,
) {
  const access = await accessTo(db, actor, id);
  if (!access)
    throw new TRPCError({
      code: "NOT_FOUND",
      message:
        "This file or folder does not exist, or it is not shared with you.",
    });
  if (!atLeast(access.role, wanted))
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        wanted === "owner"
          ? "Only the owner can do this."
          : "You can only view this. Ask the owner for edit access.",
    });
  return access;
}

/** The folders from the actor's top down to the node's parent, for breadcrumbs. */
export function crumbs(access: Access) {
  return access.chain
    .slice(1, access.rootIndex + 1)
    .reverse()
    .map((row) => ({ id: row.id, name: row.name }));
}
