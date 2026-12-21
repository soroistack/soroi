import type { DbOrTx } from "~/platform/db";
import { and, count, desc, eq, gt, isNull, lt, or } from "drizzle-orm";
import { App, AppServer, Deployment } from "~/features/apps/server/schema";
import { CloudResource } from "~/features/cloud-resources/server/schema";

// Superadmin health: ready app servers whose agent has not reported since `before`.
export function silentAppServers(db: DbOrTx, before: Date) {
  return db
    .select({
      id: AppServer.id,
      workspaceId: AppServer.workspaceId,
      serverResourceId: AppServer.serverResourceId,
      name: CloudResource.name,
      lastHeartbeatAt: AppServer.lastHeartbeatAt,
    })
    .from(AppServer)
    .innerJoin(CloudResource, eq(CloudResource.id, AppServer.serverResourceId))
    .where(
      and(
        eq(AppServer.status, "ready"),
        isNull(CloudResource.goneAt),
        or(
          isNull(AppServer.lastHeartbeatAt),
          lt(AppServer.lastHeartbeatAt, before),
        ),
      ),
    )
    .orderBy(AppServer.lastHeartbeatAt)
    .limit(50);
}

// Superadmin health: failed deploys since `since`. The error text stays out: build output may hold anything.
export async function failedDeployments(db: DbOrTx, since: Date) {
  const where = and(
    eq(Deployment.status, "failed"),
    gt(Deployment.finishedAt, since),
  );
  const [total] = await db
    .select({ total: count() })
    .from(Deployment)
    .where(where);
  const recent = await db
    .select({
      id: Deployment.id,
      appId: Deployment.appId,
      appName: App.name,
      workspaceId: Deployment.workspaceId,
      number: Deployment.number,
      finishedAt: Deployment.finishedAt,
    })
    .from(Deployment)
    .innerJoin(App, eq(App.id, Deployment.appId))
    .where(where)
    .orderBy(desc(Deployment.finishedAt))
    .limit(10);
  return { total: total?.total ?? 0, recent };
}
