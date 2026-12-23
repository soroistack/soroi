import { randomBytes } from "node:crypto";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { and, eq } from "drizzle-orm";
import { chatCall } from "~/features/calls/server/schema";
import { newMeetingCode } from "~/features/meetings/code";
import { participantsInRoom } from "~/features/room/server/livekit";

export async function createChatCall(db: DbOrTx, actor: Actor, title: string) {
  const [row] = await db
    .insert(chatCall)
    .values({
      workspaceId: actor.workspaceId,
      createdBy: actor.userId,
      title,
      code: newMeetingCode((count) => randomBytes(count)),
    })
    .returning();
  return row!;
}

/** Who is in the call now, or null when the workspace has no such call. */
export async function chatCallPeople(db: DbOrTx, actor: Actor, id: string) {
  const [row] = await db
    .select({ id: chatCall.id })
    .from(chatCall)
    .where(
      and(eq(chatCall.id, id), eq(chatCall.workspaceId, actor.workspaceId)),
    );
  return row ? participantsInRoom(row.id) : null;
}
