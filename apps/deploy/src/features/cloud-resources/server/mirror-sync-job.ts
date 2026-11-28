import type { CloudDeps } from "~/features/cloud-resources/server/project-providers";
import type { SyncSummary } from "~/features/cloud-resources/server/service";
import type { BackgroundJob } from "~/platform/background-jobs";
import type { DbOrTx } from "~/platform/db";
import { defaultCloudDeps } from "~/features/cloud-resources/server/project-providers";
import { syncProjectMirror } from "~/features/cloud-resources/server/service";
import { listProjects } from "~/features/project-pool/server/service";
import { listAllWorkspaces } from "~/features/workspaces/server/service";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

// Syncs every project in the pool. One project failing does not stop the others.
export async function syncAllProjects(
  database: DbOrTx,
  deps: CloudDeps = defaultCloudDeps,
) {
  const projects = await listProjects(database);
  const workspaces = await listAllWorkspaces(database);
  const results = new Map<string, SyncSummary | Error>();
  for (const project of projects) {
    const placedWorkspaceIds = new Set(
      workspaces
        .filter((workspace) => workspace.hetznerProjectId === project.id)
        .map((workspace) => workspace.id),
    );
    try {
      results.set(
        project.id,
        await syncProjectMirror(
          database,
          { projectId: project.id, placedWorkspaceIds },
          deps,
        ),
      );
    } catch (error) {
      console.error(`Mirror sync failed for project ${project.id}`, error);
      results.set(
        project.id,
        new Error("Mirror sync failed", { cause: error }),
      );
    }
  }
  return results;
}

export const mirrorSyncJob: BackgroundJob = {
  name: "cloud-resources.sync-mirror",
  intervalMs: env.RESOURCE_SYNC_INTERVAL_MS,
  run: async () => {
    await syncAllProjects(db);
  },
};
