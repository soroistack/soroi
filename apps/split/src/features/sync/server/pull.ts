import type { Actor } from "~/features/groups/server/service";
import type { Db, DbOrTx } from "~/platform/db";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { activity } from "~/features/activity/server/schema";
import { entry, share } from "~/features/entries/server/schema";
import { group, person } from "~/features/groups/server/schema";
import { inYourGroups } from "~/features/groups/server/service";
import { authUser } from "~/features/members/server/auth-tables";
import { removed } from "~/features/sync/server/schema";

// A first pull brings this many of the newest activity rows per group. Later pulls bring every new row.
export const FIRST_ACTIVITY = 50;

// A cursor is the person and the oldest transaction that was still open at the last pull.
// Rows written from that transaction on come again, so no change is missed; an app may see a row twice.
const CURSOR = /^([0-9a-f-]{36})\.(\d{1,20})$/;

export function makeCursor(userId: string, xmin: string) {
  return `${userId}.${xmin}`;
}

/** The transaction id to read from, or null when the app needs everything again. */
export function readCursor(
  cursor: string | null | undefined,
  userId: string,
  xmax: bigint,
) {
  const match = cursor ? CURSOR.exec(cursor) : null;
  if (!match || match[1] !== userId) return null;
  // A cursor from the future means the database was restored. Start over.
  return BigInt(match[2]!) > xmax ? null : match[2]!;
}

const changedSince = (column: unknown, since: string | null) =>
  since ? sql`${column} >= ${since}::xid8` : undefined;

async function sharesOf(db: DbOrTx, entryIds: string[]) {
  if (!entryIds.length) return new Map<string, ShareRow[]>();
  const rows = await db
    .select({
      entryId: share.entryId,
      personId: share.personId,
      paid: share.paid,
      owed: share.owed,
      weight: share.weight,
    })
    .from(share)
    .where(inArray(share.entryId, entryIds));
  const byEntry = new Map<string, ShareRow[]>();
  for (const { entryId, ...row } of rows) {
    const list = byEntry.get(entryId) ?? [];
    list.push(row);
    byEntry.set(entryId, list);
  }
  return byEntry;
}

type ShareRow = {
  personId: string;
  paid: number;
  owed: number;
  weight: number | null;
};

/**
 * What changed in the person's groups since the cursor. `groupIds` lists every group they are in now:
 * an app drops the groups it has that are not in it, and pulls everything again for one it lacks. Without a usable cursor it returns every group
 * and live entry with full: true, and the app replaces its copy.
 */
export async function pull(db: Db, actor: Actor, cursor?: string | null) {
  return db.transaction(
    async (tx) => {
      const snapshot = await tx.execute<{ xmin: string; xmax: string }>(
        sql`select pg_snapshot_xmin(pg_current_snapshot())::text as xmin,
                   pg_snapshot_xmax(pg_current_snapshot())::text as xmax`,
      );
      const { xmin, xmax } = snapshot.rows[0]!;
      const since = readCursor(cursor, actor.userId, BigInt(xmax));
      const mine = inYourGroups(group.id, actor);
      const groupIds = (
        await tx.select({ id: group.id }).from(group).where(mine)
      ).map((row) => row.id);

      const groups = await tx
        .select({
          id: group.id,
          name: group.name,
          currency: group.currency,
          createdAt: group.createdAt,
          updatedAt: group.updatedAt,
        })
        .from(group)
        .where(and(mine, changedSince(group.xid, since)));

      const people = await tx
        .select({
          id: person.id,
          groupId: person.groupId,
          name: person.name,
          userId: person.userId,
          email: person.email,
          position: person.position,
        })
        .from(person)
        .innerJoin(group, eq(group.id, person.groupId))
        .where(and(mine, changedSince(person.xid, since)))
        .orderBy(asc(person.groupId), asc(person.position));

      const entries = await tx
        .select({
          id: entry.id,
          groupId: entry.groupId,
          kind: entry.kind,
          title: entry.title,
          amount: entry.amount,
          day: entry.day,
          splitMode: entry.splitMode,
          note: entry.note,
          revision: entry.revision,
          createdAt: entry.createdAt,
          updatedAt: entry.updatedAt,
          deletedAt: entry.deletedAt,
        })
        .from(entry)
        .innerJoin(group, eq(group.id, entry.groupId))
        .where(
          and(
            mine,
            // A first pull needs no deleted entries. Later pulls bring deletes, so apps hide them.
            since ? changedSince(entry.xid, since) : isNull(entry.deletedAt),
          ),
        );
      const shares = await sharesOf(
        tx,
        entries.map((item) => item.id),
      );

      const ranked = tx
        .select({
          id: activity.id,
          groupId: activity.groupId,
          actorId: activity.actorId,
          actorName:
            sql<string>`coalesce(nullif(${authUser.name}, ''), ${authUser.email}, 'Someone')`.as(
              "actor_name",
            ),
          via: activity.via,
          kind: activity.kind,
          entryId: activity.entryId,
          text: activity.text,
          changes: activity.changes,
          createdAt: activity.createdAt,
          rank: sql<number>`row_number() over (partition by ${activity.groupId} order by ${activity.createdAt} desc)`.as(
            "rank",
          ),
        })
        .from(activity)
        .leftJoin(authUser, eq(authUser.id, activity.actorId))
        .where(
          and(
            inYourGroups(activity.groupId, actor),
            changedSince(activity.xid, since),
          ),
        )
        .as("ranked");
      const log = await tx
        .select()
        .from(ranked)
        .where(since ? undefined : sql`${ranked.rank} <= ${FIRST_ACTIVITY}`)
        .orderBy(desc(ranked.createdAt));

      const gone = since
        ? await tx
            .select({ kind: removed.kind, id: removed.id })
            .from(removed)
            .where(
              and(
                inYourGroups(removed.groupId, actor),
                changedSince(removed.xid, since),
              ),
            )
        : [];

      return {
        cursor: makeCursor(actor.userId, xmin),
        full: since === null,
        groupIds,
        groups,
        people: people.map(({ email, ...item }) => {
          const isYou = item.userId === actor.userId;
          return {
            ...item,
            userId: email && !isYou ? null : item.userId,
            isYou,
          };
        }),
        entries: entries.map((item) => ({
          ...item,
          shares: shares.get(item.id) ?? [],
        })),
        activity: log.map((row) => ({
          id: row.id,
          groupId: row.groupId,
          actorId: row.actorId,
          actorName: row.actorName,
          isYou: row.actorId === actor.userId,
          via: row.via,
          kind: row.kind,
          entryId: row.entryId,
          text: row.text,
          changes: row.changes,
          createdAt: row.createdAt,
        })),
        removed: {
          groups: gone
            .filter((row) => row.kind === "group")
            .map((row) => row.id),
          people: gone
            .filter((row) => row.kind === "person")
            .map((row) => row.id),
          entries: gone
            .filter((row) => row.kind === "entry")
            .map((row) => row.id),
        },
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

export type PullResult = Awaited<ReturnType<typeof pull>>;
