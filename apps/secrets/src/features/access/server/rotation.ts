import type { RotationRow } from "~/features/access/rotation-types";
import type { SecretKind } from "~/features/secrets/secret-kinds";
import type { DbOrTx } from "~/platform/db";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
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
import { authUser } from "~/platform/auth-tables";
import {
  rotationDismissal,
  activity,
  item,
  project,
  projectAccess,
  secret,
} from "~/platform/schema";

export type RotationFilter = {
  workspaceId: string;
  userId?: string;
  projectIds?: string[];
};

// A secret or end-to-end item needs rotation after a revoke when all of these hold:
// it existed before the revoke, its hidden value has not changed since,
// nobody dismissed it for this or a later revoke, and the person has no access again.
export async function rotationItems(
  db: DbOrTx,
  filter: RotationFilter,
): Promise<RotationRow[]> {
  if (filter.projectIds?.length === 0) return [];
  const rows = [
    ...(await secretRows(db, filter)),
    ...(await endToEndRows(db, filter)),
  ];
  const exposure = await exposureCounts(db, rows);
  return rows
    .map((row) => ({
      ...row,
      // Not null: the queries only read revoked grants.
      revokedAt: row.revokedAt as Date,
      ...(exposure.get(`${row.userId}:${row.secretId}`) ?? {
        opened: 0,
        lastOpenedAt: null,
      }),
    }))
    .sort(
      (a, b) =>
        b.revokedAt.getTime() - a.revokedAt.getTime() ||
        b.opened - a.opened ||
        (a.secretName ?? "").localeCompare(b.secretName ?? ""),
    );
}

function stillExposed(
  target: { id: AnyPgColumn; createdAt: AnyPgColumn; valueChangedAt: AnyPgColumn },
  filter: RotationFilter,
) {
  return and(
    eq(project.workspaceId, filter.workspaceId),
    isNotNull(projectAccess.revokedAt),
    lt(target.createdAt, projectAccess.revokedAt),
    lt(target.valueChangedAt, projectAccess.revokedAt),
    sql`not exists (
      select 1 from ${rotationDismissal} d
      join ${projectAccess} a on a.id = d.access_id
      where d.secret_id = ${target.id}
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
  );
}

const grantColumns = {
  accessId: projectAccess.id,
  userId: projectAccess.userId,
  userName: authUser.name,
  userEmail: authUser.email,
  revokedAt: projectAccess.revokedAt,
  projectId: project.id,
  projectName: project.name,
};

function secretRows(db: DbOrTx, filter: RotationFilter) {
  return db
    .selectDistinctOn([secret.id, projectAccess.userId], {
      ...grantColumns,
      secretId: secret.id,
      secretName: secret.name,
      kind: secret.kind,
      valueChangedAt: secret.valueChangedAt,
      encrypted: sql<boolean>`false`,
    })
    .from(projectAccess)
    .innerJoin(project, eq(project.id, projectAccess.projectId))
    .innerJoin(secret, eq(secret.projectId, projectAccess.projectId))
    .leftJoin(authUser, eq(authUser.id, projectAccess.userId))
    .where(stillExposed(secret, filter))
    .orderBy(secret.id, projectAccess.userId, desc(projectAccess.revokedAt));
}

// Names and kinds of end-to-end items are encrypted. The client fills them in when it holds the vault key.
function endToEndRows(db: DbOrTx, filter: RotationFilter) {
  return db
    .selectDistinctOn([item.id, projectAccess.userId], {
      ...grantColumns,
      secretId: item.id,
      secretName: sql<string | null>`null`,
      kind: sql<SecretKind | null>`null`,
      valueChangedAt: item.valueChangedAt,
      encrypted: sql<boolean>`true`,
    })
    .from(projectAccess)
    .innerJoin(project, eq(project.id, projectAccess.projectId))
    .innerJoin(
      item,
      and(eq(item.projectId, projectAccess.projectId), isNull(item.deletedAt)),
    )
    .leftJoin(authUser, eq(authUser.id, projectAccess.userId))
    .where(stillExposed(item, filter))
    .orderBy(item.id, projectAccess.userId, desc(projectAccess.revokedAt));
}

// How often each person opened each secret. A secret the person copied is the first one to rotate.
async function exposureCounts(
  db: DbOrTx,
  rows: { userId: string; secretId: string }[],
) {
  const result = new Map<
    string,
    { opened: number; lastOpenedAt: Date | null }
  >();
  if (rows.length === 0) return result;
  const counts = await db
    .select({
      userId: activity.actorId,
      secretId: activity.secretId,
      opened: count(),
      lastOpenedAt: max(activity.at),
    })
    .from(activity)
    .where(
      and(
        inArray(activity.action, [
          "secret.reveal",
          "secret.copy",
          "secret.agent_reveal",
          "secret.export",
          "item.reveal",
          "item.copy",
        ]),
        inArray(activity.actorId, [...new Set(rows.map((row) => row.userId))]),
        inArray(activity.secretId, [
          ...new Set(rows.map((row) => row.secretId)),
        ]),
      ),
    )
    .groupBy(activity.actorId, activity.secretId);
  for (const row of counts) {
    result.set(`${row.userId}:${row.secretId}`, {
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
