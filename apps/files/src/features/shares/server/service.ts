import { randomBytes } from "node:crypto";
import type { Actor } from "~/features/nodes/server/access";
import type { ShareRole } from "~/features/nodes/server/schema";
import type { Member } from "~/features/nodes/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { isMember, workspaceMembers } from "~/features/members/server/members";
import { requireAccess } from "~/features/nodes/server/access";
import { node, share } from "~/features/nodes/server/schema";
import { getNode, openFolder } from "~/features/nodes/server/service";

// 128 bits, URL-safe. The token is the whole secret of a link.
function newToken() {
  return randomBytes(16).toString("base64url");
}

/** The link and the people of a node, plus who else in the workspace could get it. Owner only. */
export async function sharesOf(db: DbOrTx, actor: Member, nodeId: string) {
  const access = await requireAccess(db, actor, nodeId, "owner");
  const rows = await db
    .select({ userId: share.userId, token: share.token, role: share.role })
    .from(share)
    .where(eq(share.nodeId, nodeId));
  const members = await workspaceMembers(db, access.chain[0]!.workspaceId);
  const byId = new Map(members.map((row) => [row.id, row]));
  const link = rows.find((row) => row.token);
  return {
    link: link ? { token: link.token!, role: link.role } : null,
    people: rows
      .filter((row) => row.userId && byId.has(row.userId))
      .map((row) => ({ ...byId.get(row.userId!)!, role: row.role })),
    candidates: members.filter(
      (row) =>
        row.id !== actor.userId && !rows.some((item) => item.userId === row.id),
    ),
  };
}

/** Turns the link on with a role, changes its role, or turns it off for good (role null). */
export async function setLink(
  db: DbOrTx,
  actor: Member,
  input: { nodeId: string; role: ShareRole | null },
) {
  const access = await requireAccess(db, actor, input.nodeId, "owner");
  const where = and(eq(share.nodeId, input.nodeId), isNotNull(share.token));
  if (input.role === null) {
    await db.delete(share).where(where);
    return { token: null };
  }
  const [existing] = await db.select().from(share).where(where);
  if (existing) {
    await db.update(share).set({ role: input.role }).where(where);
    return { token: existing.token };
  }
  const [created] = await db
    .insert(share)
    .values({
      nodeId: input.nodeId,
      workspaceId: access.chain[0]!.workspaceId,
      token: newToken(),
      role: input.role,
      createdBy: actor.userId,
    })
    .returning({ token: share.token });
  return { token: created!.token };
}

/** Shares with a member of the workspace, changes their role, or stops sharing (role null). */
export async function setPerson(
  db: DbOrTx,
  actor: Member,
  input: { nodeId: string; userId: string; role: ShareRole | null },
) {
  const access = await requireAccess(db, actor, input.nodeId, "owner");
  const workspaceId = access.chain[0]!.workspaceId;
  const where = and(
    eq(share.nodeId, input.nodeId),
    eq(share.userId, input.userId),
  );
  if (input.role === null) {
    await db.delete(share).where(where);
    return { ok: true };
  }
  if (input.userId === actor.userId)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "You own this already.",
    });
  if (!(await isMember(db, workspaceId, input.userId)))
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Share only with people in this workspace.",
    });
  await db
    .insert(share)
    .values({
      nodeId: input.nodeId,
      workspaceId,
      userId: input.userId,
      role: input.role,
      createdBy: actor.userId,
    })
    .onConflictDoUpdate({
      target: [share.nodeId, share.userId],
      set: { role: input.role },
    });
  return { ok: true };
}

/** What a link shows: the shared file, or a folder in the shared folder with its items. */
export async function openLink(
  db: DbOrTx,
  input: { token: string; folderId?: string },
) {
  const actor: Actor = { kind: "link", token: input.token };
  const [row] = await db
    .select({ nodeId: share.nodeId, kind: node.kind, name: node.name })
    .from(share)
    .innerJoin(node, eq(node.id, share.nodeId))
    .where(and(eq(share.token, input.token), sql`${node.trashedAt} is null`));
  if (!row)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This link was turned off, or it never worked.",
    });
  if (row.kind === "file") {
    const file = await getNode(db, actor, row.nodeId);
    return { kind: "file" as const, root: row, file };
  }
  const folder = await openFolder(db, actor, input.folderId ?? row.nodeId);
  return { kind: "folder" as const, root: row, folder };
}
