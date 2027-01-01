import type { Actor } from "~/features/groups/server/service";
import type { DbOrTx } from "~/platform/db";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { activity } from "~/features/activity/server/schema";
import { group, person } from "~/features/groups/server/schema";
import { inYourGroups } from "~/features/groups/server/service";
import { authUser } from "~/features/members/server/auth-tables";

export type ActivityKind =
  | "group_created"
  | "group_renamed"
  | "currency_changed"
  | "person_added"
  | "person_changed"
  | "person_removed"
  | "entry_added"
  | "entry_edited"
  | "entry_deleted"
  | "entry_restored"
  | "payment_confirmed";

async function acceptInvite(db: DbOrTx, actor: Actor, groupId: string) {
  await db
    .update(person)
    .set({ email: null })
    .where(
      and(
        eq(person.groupId, groupId),
        eq(person.userId, actor.userId),
        isNotNull(person.email),
      ),
    );
}

export async function logActivity(
  db: DbOrTx,
  actor: Actor,
  item: {
    groupId: string;
    kind: ActivityKind;
    text: string;
    entryId?: string;
    changes?: string[];
  },
) {
  await db.insert(activity).values({
    groupId: item.groupId,
    actorId: actor.userId,
    via: actor.via ?? null,
    kind: item.kind,
    entryId: item.entryId ?? null,
    text: item.text,
    changes: item.changes ?? [],
  });
  await acceptInvite(db, actor, item.groupId);
}

export const ACTIVITY_PAGE = 50;

// The cursor is "<createdAt ISO>|<id>" of the last row of the page before.
function parseCursor(cursor: string | null | undefined) {
  if (!cursor) return null;
  const [at, id] = cursor.split("|");
  const date = new Date(at ?? "");
  if (!id || Number.isNaN(date.getTime())) return null;
  return { at: date, id };
}

// Newest first, for all of the viewer's groups or one group.
export async function listActivity(
  db: DbOrTx,
  actor: Actor,
  input: { groupId?: string; cursor?: string | null; limit?: number },
) {
  const limit = Math.min(input.limit ?? ACTIVITY_PAGE, 200);
  const after = parseCursor(input.cursor);
  const rows = await db
    .select({
      id: activity.id,
      groupId: activity.groupId,
      groupName: group.name,
      actorId: activity.actorId,
      actorName: sql<string>`coalesce(nullif(${authUser.name}, ''), ${authUser.email}, 'Someone')`,
      via: activity.via,
      kind: activity.kind,
      entryId: activity.entryId,
      text: activity.text,
      changes: activity.changes,
      createdAt: activity.createdAt,
    })
    .from(activity)
    .innerJoin(group, eq(group.id, activity.groupId))
    .leftJoin(authUser, eq(authUser.id, activity.actorId))
    .where(
      and(
        inYourGroups(activity.groupId, actor),
        input.groupId ? eq(activity.groupId, input.groupId) : undefined,
        after
          ? sql`(${activity.createdAt}, ${activity.id}) < (${after.at.toISOString()}::timestamptz, ${after.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(desc(activity.createdAt), desc(activity.id))
    .limit(limit + 1);
  const items = rows.slice(0, limit).map((row) => ({
    ...row,
    isYou: row.actorId === actor.userId,
  }));
  const last = items.at(-1);
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? `${last.createdAt.toISOString()}|${last.id}`
        : null,
  };
}
