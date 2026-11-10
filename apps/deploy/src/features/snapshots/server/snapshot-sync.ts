import type { SnapshotDeps } from "~/features/snapshots/server/operations";
import type { DbOrTx } from "~/platform/db";
import {
  defaultCloudDeps,
  findResourceByHetznerId,
  listResources,
  recordResource,
} from "~/features/cloud-resources/server/service";
import { openSnapshotUsage } from "~/features/snapshots/server/snapshot-billing";
import { listAllWorkspaces } from "~/features/workspaces/server/service";

export interface SnapshotSyncSummary {
  adoptedBackups: number;
  billedSnapshots: number;
  failedProjects: string[];
}

// Backups carry no Dokkr labels, so the mirror sync cannot adopt them.
// A backup belongs to the workspace that owns the server it is bound to.
async function adoptBackups(
  db: DbOrTx,
  projectId: string,
  workspaceIds: string[],
  deps: SnapshotDeps,
) {
  const { cloud } = await deps.providers(db, projectId, "background");
  const backups = await cloud.listImages({ types: ["backup"] });
  let adopted = 0;
  for (const workspaceId of workspaceIds) {
    const servers = await listResources(db, workspaceId, "server");
    const owned = new Set(
      servers
        .filter((server) => server.hetznerProjectId === projectId)
        .map((server) => Number(server.hetznerId)),
    );
    for (const backup of backups) {
      if (backup.boundToServerId === null) continue;
      if (!owned.has(backup.boundToServerId)) continue;
      const known = await findResourceByHetznerId(db, {
        workspaceId,
        projectId,
        kind: "image",
        hetznerId: backup.id,
      });
      if (known) continue;
      await recordResource(db, {
        workspaceId,
        projectId,
        kind: "image",
        data: backup,
        name: backup.description,
      });
      adopted += 1;
    }
  }
  return adopted;
}

// Adopts server backups and starts billing finished snapshots.
// The mirror sync refreshes image data. This adds what the mirror cannot know.
export async function syncSnapshots(
  db: DbOrTx,
  options: { projectIds?: readonly string[] } = {},
  deps: SnapshotDeps = defaultCloudDeps,
): Promise<SnapshotSyncSummary> {
  const summary: SnapshotSyncSummary = {
    adoptedBackups: 0,
    billedSnapshots: 0,
    failedProjects: [],
  };
  const workspaces = await listAllWorkspaces(db);
  const byProject = new Map<string, string[]>();
  for (const workspace of workspaces) {
    if (!workspace.hetznerProjectId) continue;
    if (
      options.projectIds &&
      !options.projectIds.includes(workspace.hetznerProjectId)
    ) {
      continue;
    }
    const ids = byProject.get(workspace.hetznerProjectId) ?? [];
    ids.push(workspace.id);
    byProject.set(workspace.hetznerProjectId, ids);
  }
  for (const [projectId, workspaceIds] of byProject) {
    try {
      summary.adoptedBackups += await adoptBackups(
        db,
        projectId,
        workspaceIds,
        deps,
      );
    } catch (error) {
      console.error(`Backup sync failed for project ${projectId}`, error);
      summary.failedProjects.push(projectId);
    }
    for (const workspaceId of workspaceIds) {
      const images = await listResources(db, workspaceId, "image");
      for (const image of images) {
        const usage = await openSnapshotUsage(db, image, {
          pricing: deps.pricing,
        });
        if (usage) summary.billedSnapshots += 1;
      }
    }
  }
  return summary;
}
