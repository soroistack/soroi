import type { DbOrTx } from "~/platform/db";
import { and, inArray, isNull, lt, or } from "drizzle-orm";
import { ManagedDatabase } from "~/features/databases/server/schema";

// Superadmin health: running managed databases whose agent has not reported since `before`.
export function silentDatabases(db: DbOrTx, before: Date) {
  return db
    .select({
      id: ManagedDatabase.id,
      workspaceId: ManagedDatabase.workspaceId,
      name: ManagedDatabase.name,
      status: ManagedDatabase.status,
      lastHeartbeatAt: ManagedDatabase.lastHeartbeatAt,
    })
    .from(ManagedDatabase)
    .where(
      and(
        inArray(ManagedDatabase.status, ["available", "degraded"]),
        or(
          isNull(ManagedDatabase.lastHeartbeatAt),
          lt(ManagedDatabase.lastHeartbeatAt, before),
        ),
      ),
    )
    .orderBy(ManagedDatabase.lastHeartbeatAt)
    .limit(50);
}
