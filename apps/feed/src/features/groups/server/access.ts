import type { AnyColumn } from "drizzle-orm";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, sql } from "drizzle-orm";
import { group, member } from "~/features/groups/server/schema";

// via is the agent's client name when the change comes over MCP.
export type Actor = { userId: string; via?: string };

export const notFound = (what: string) =>
  new TRPCError({ code: "NOT_FOUND", message: `${what} not found.` });
export const badRequest = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });
export const forbidden = (message: string) =>
  new TRPCError({ code: "FORBIDDEN", message });

// The groups the actor is a member of.
export function yourGroupIds(actor: Actor) {
  return sql`(select ${member.groupId} from ${member} where ${member.userId} = ${actor.userId})`;
}

export function inYourGroups(column: AnyColumn, actor: Actor) {
  return sql`${column} in ${yourGroupIds(actor)}`;
}

// The group and the actor's own membership in it. Strangers get "not found", not "forbidden".
export async function requireGroup(db: DbOrTx, actor: Actor, groupId: string) {
  const [row] = await db
    .select({ group, role: member.role })
    .from(group)
    .innerJoin(
      member,
      and(eq(member.groupId, group.id), eq(member.userId, actor.userId)),
    )
    .where(eq(group.id, groupId));
  if (!row) throw notFound("Group");
  return { ...row.group, role: row.role };
}

export async function requireOwner(db: DbOrTx, actor: Actor, groupId: string) {
  const found = await requireGroup(db, actor, groupId);
  if (found.role !== "owner")
    throw forbidden("Only the owner of the group can do that.");
  return found;
}
