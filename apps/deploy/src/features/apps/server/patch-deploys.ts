import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { queueDeployment } from "~/features/apps/server/deployments";
import { App, AppServer, Deployment } from "~/features/apps/server/schema";
import { CloudResource } from "~/features/cloud-resources/server/schema";

// Apps with a live deployment and what its image runs. All workspaces when workspaceId is null.
export async function listAppsForPatching(
  db: DbOrTx,
  workspaceId: string | null,
) {
  const rows = await db
    .select({
      id: App.id,
      workspaceId: App.workspaceId,
      name: App.name,
      status: App.status,
      appServerId: App.appServerId,
      serverResourceId: App.serverResourceId,
      deploymentId: Deployment.id,
      sourceMode: App.sourceMode,
      sourceKind: Deployment.sourceKind,
      commitSha: Deployment.commitSha,
      buildKind: Deployment.buildKind,
      runtimes: Deployment.runtimes,
      finishedAt: Deployment.finishedAt,
    })
    .from(App)
    .innerJoin(Deployment, eq(Deployment.id, App.currentDeploymentId))
    .where(
      and(
        isNull(App.deletedAt),
        workspaceId ? eq(App.workspaceId, workspaceId) : undefined,
      ),
    );
  // A git build that still runs after a switch to CI images is no longer Dokkr's to rebuild.
  return rows.map(({ sourceMode, ...row }) => ({
    ...row,
    sourceKind: sourceMode === "image" ? ("image" as const) : row.sourceKind,
    runtimes: row.runtimes ?? [],
  }));
}

// Ready app servers with their name and the facts their agent last reported.
export async function listAppServersForPatching(
  db: DbOrTx,
  workspaceId: string | null,
) {
  const rows = await db
    .select({
      id: AppServer.id,
      workspaceId: AppServer.workspaceId,
      serverResourceId: AppServer.serverResourceId,
      name: CloudResource.name,
      lastHeartbeatAt: AppServer.lastHeartbeatAt,
      latestMetrics: AppServer.latestMetrics,
    })
    .from(AppServer)
    .innerJoin(CloudResource, eq(CloudResource.id, AppServer.serverResourceId))
    .where(
      and(
        eq(AppServer.status, "ready"),
        isNull(CloudResource.goneAt),
        workspaceId ? eq(AppServer.workspaceId, workspaceId) : undefined,
      ),
    );
  return rows.map(({ latestMetrics, ...row }) => ({
    ...row,
    host: latestMetrics?.host ?? null,
    postgresVersion: latestMetrics?.postgres?.version ?? null,
  }));
}

export async function deploymentStatuses(db: DbOrTx, ids: string[]) {
  if (ids.length === 0) return [];
  return db
    .select({
      id: Deployment.id,
      status: Deployment.status,
      finishedAt: Deployment.finishedAt,
      runtimes: Deployment.runtimes,
    })
    .from(Deployment)
    .where(inArray(Deployment.id, ids));
}

// Builds the live commit again. Null when the app has no live git deploy, or when another deploy
// waits or runs: that deploy brings the newest patch itself.
export async function queuePatchDeployment(
  db: DbOrTx,
  appId: string,
  deps: { box: SecretBox; now: Date },
) {
  const [live] = await db
    .select({
      sourceKind: Deployment.sourceKind,
      branch: Deployment.branch,
      commitSha: Deployment.commitSha,
      commitMessage: Deployment.commitMessage,
      commitAuthor: Deployment.commitAuthor,
    })
    .from(App)
    .innerJoin(Deployment, eq(Deployment.id, App.currentDeploymentId))
    // An app switched to CI images may still run a git build. Its CI brings the patches now.
    .where(
      and(eq(App.id, appId), eq(App.sourceMode, "git"), isNull(App.deletedAt)),
    );
  if (live?.sourceKind !== "git" || !live.commitSha) return null;
  const outcome = await queueDeployment(
    db,
    {
      appId,
      trigger: "patch",
      sourceKind: "git",
      branch: live.branch,
      commitSha: live.commitSha,
      commitMessage: live.commitMessage,
      commitAuthor: live.commitAuthor,
      onlyWhenIdle: true,
    },
    deps,
  );
  return outcome.deployment;
}
