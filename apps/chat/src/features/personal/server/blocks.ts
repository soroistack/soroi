import type { channel } from "~/features/channels/server/schema";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, or } from "drizzle-orm";
import { personalBlock } from "~/features/personal/server/schema";

/** True when one of the two blocked the other. */
export async function isBlocked(db: DbOrTx, a: string, b: string) {
  const [row] = await db
    .select({ userId: personalBlock.userId })
    .from(personalBlock)
    .where(
      or(
        and(eq(personalBlock.userId, a), eq(personalBlock.blockedId, b)),
        and(eq(personalBlock.userId, b), eq(personalBlock.blockedId, a)),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** Which of these people blocked the person. */
export async function blockersOf(
  db: DbOrTx,
  userId: string,
  among: string[],
): Promise<string[]> {
  if (!among.length) return [];
  const rows = await db
    .select({ userId: personalBlock.userId })
    .from(personalBlock)
    .where(
      and(
        eq(personalBlock.blockedId, userId),
        inArray(personalBlock.userId, among),
      ),
    );
  return rows.map((row) => row.userId);
}

/** Whether the person can write in a chat of two: "mine" when they blocked the other, "theirs" when only the other did. */
export async function blockState(
  db: DbOrTx,
  actor: Actor,
  room: typeof channel.$inferSelect,
): Promise<"mine" | "theirs" | null> {
  if (room.workspaceId !== PERSONAL_SPACE || room.kind !== "direct")
    return null;
  const other = room.directKey!.split(":").find((id) => id !== actor.userId)!;
  if ((await blockersOf(db, other, [actor.userId])).length) return "mine";
  return (await blockersOf(db, actor.userId, [other])).length ? "theirs" : null;
}

/** Between two people a block stops both sides: messages, edits, reactions, files and calls. */
export async function refuseBlocked(
  db: DbOrTx,
  actor: Actor,
  room: typeof channel.$inferSelect,
) {
  if (await blockState(db, actor, room))
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You cannot write in this chat now.",
    });
}

export async function block(db: DbOrTx, actor: Actor, userId: string) {
  await db
    .insert(personalBlock)
    .values({ userId: actor.userId, blockedId: userId })
    .onConflictDoNothing();
}

export async function unblock(db: DbOrTx, actor: Actor, userId: string) {
  await db
    .delete(personalBlock)
    .where(
      and(
        eq(personalBlock.userId, actor.userId),
        eq(personalBlock.blockedId, userId),
      ),
    );
}
