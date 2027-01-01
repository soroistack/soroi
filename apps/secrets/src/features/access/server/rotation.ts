import type { RotationRow } from "~/features/access/rotation-types";
import type { DbOrTx } from "~/platform/db";
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  max,
  sql,
} from "drizzle-orm";
import { authUser, emailInWorkspace } from "~/platform/auth-tables";
import {
  activity,
  item,
  project,
  projectAccess,
  rotationDismissal,
} from "~/platform/schema";

export type RotationFilter = {
  workspaceId: string;
  userId?: string;
  projectIds?: string[];
};

// An item needs rotation after a revoke when all of these hold: it existed before the revoke,
// its value has not changed since, nobody kept it for this or a later revoke,
// and the person has no access again. Names are encrypted: the browser fills them in.
export async function rotationItems(
  db: DbOrTx,
  filter: RotationFilter,
): Promise<RotationRow[]> {
  if (filter.projectIds?.length === 0) return [];
  const rows = await db
    .selectDistinctOn([item.id, projectAccess.userId], {
      accessId: projectAccess.id,
      userId: projectAccess.userId,
      userName: authUser.name,
      userEmail: emailInWorkspace(filter.workspaceId),
      revokedAt: projectAccess.revokedAt,
      projectId: project.id,
      projectName: project.name,
      itemId: item.id,
      valueChangedAt: item.valueChangedAt,
    })
    .from(projectAccess)
    .innerJoin(project, eq(project.id, projectAccess.projectId))
    .innerJoin(
      item,
      and(eq(item.projectId, projectAccess.projectId), isNull(item.deletedAt)),
    )
    .leftJoin(authUser, eq(authUser.id, projectAccess.userId))
    .where(
      and(
        eq(project.workspaceId, filter.workspaceId),
        isNotNull(projectAccess.revokedAt),
        lt(item.createdAt, projectAccess.revokedAt),
        lt(item.valueChangedAt, projectAccess.revokedAt),
        sql`not exists (
          select 1 from ${rotationDismissal} d
          join ${projectAccess} a on a.id = d.access_id
          where d.item_id = ${item.id}
            and a.user_id = ${projectAccess.userId}
            and a.project_id = ${projectAccess.projectId}
            and a.revoked_at >= ${projectAccess.revokedAt}
        )`,
        sql`not exists (
          select 1 from ${projectAccess} again
          where again.project_id = ${projectAccess.projectId}
            and again.user_id = ${projectAccess.userId}
            and again.revoked_at is null
        )`,
        filter.userId ? eq(projectAccess.userId, filter.userId) : undefined,
        filter.projectIds ? inArray(project.id, filter.projectIds) : undefined,
      ),
    )
    .orderBy(item.id, projectAccess.userId, desc(projectAccess.revokedAt));

  const exposure = await exposureCounts(db, rows);
  return rows
    .map((row) => ({
      ...row,
      // Not null: the query only reads revoked grants.
      revokedAt: row.revokedAt as Date,
      ...(exposure.get(`${row.userId}:${row.itemId}`) ?? {
        opened: 0,
        lastOpenedAt: null,
      }),
    }))
    .sort(
      (a, b) =>
        b.revokedAt.getTime() - a.revokedAt.getTime() || b.opened - a.opened,
    );
}

// How often each person opened each item. An item the person copied is the first one to rotate.
async function exposureCounts(
  db: DbOrTx,
  rows: { userId: string; itemId: string }[],
) {
  const result = new Map<
    string,
    { opened: number; lastOpenedAt: Date | null }
  >();
  if (rows.length === 0) return result;
  const counts = await db
    .select({
      userId: activity.actorId,
      itemId: activity.itemId,
      opened: count(),
      lastOpenedAt: max(activity.at),
    })
    .from(activity)
    .where(
      and(
        inArray(activity.action, ["item.reveal", "item.copy"]),
        inArray(activity.actorId, [...new Set(rows.map((row) => row.userId))]),
        inArray(activity.itemId, [...new Set(rows.map((row) => row.itemId))]),
      ),
    )
    .groupBy(activity.actorId, activity.itemId);
  for (const row of counts) {
    result.set(`${row.userId}:${row.itemId}`, {
      opened: row.opened,
      lastOpenedAt: row.lastOpenedAt,
    });
  }
  return result;
}

// Every grant a person had in the workspace, newest first.
export function accessHistory(db: DbOrTx, workspaceId: string, userId: string) {
  return db
    .select({
      accessId: projectAccess.id,
      projectId: project.id,
      projectName: project.name,
      canEdit: projectAccess.canEdit,
      grantedAt: projectAccess.grantedAt,
      revokedAt: projectAccess.revokedAt,
    })
    .from(projectAccess)
    .innerJoin(project, eq(project.id, projectAccess.projectId))
    .where(
      and(
        eq(project.workspaceId, workspaceId),
        eq(projectAccess.userId, userId),
      ),
    )
    .orderBy(
      asc(sql`${projectAccess.revokedAt} is not null`),
      asc(project.name),
    );
}
