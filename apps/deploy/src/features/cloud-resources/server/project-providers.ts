import type { ProjectProviders } from "~/features/cloud-resources/server/resource-fields";
import type { DbOrTx } from "~/platform/db";
import type { Priority } from "~/providers/hetzner/rate-limit";
import {
  createHetznerProvider,
  createHetznerStorageBoxProvider,
} from "~/providers/hetzner/capabilities";

// Builds the providers of one Orbit Hetzner project. Tests pass a factory backed by the fake API.
export type ProjectProviderFactory = (
  db: DbOrTx,
  projectId: string,
  priority: Priority,
) => Promise<ProjectProviders>;

export interface CloudDeps {
  providers: ProjectProviderFactory;
}

export const hetznerProjectProviders: ProjectProviderFactory = async (
  db,
  projectId,
  priority,
) => {
  // Loaded on use. Both read the server env, and the operation registry imports this file.
  const { getProjectToken } =
    await import("~/features/project-pool/server/service");
  const { createProjectClients } =
    await import("~/providers/hetzner/project-clients");
  const token = await getProjectToken(db, projectId);
  const clients = createProjectClients({ projectId, token });
  return {
    cloud: createHetznerProvider(clients.cloud.withPriority(priority)),
    storageBox: createHetznerStorageBoxProvider(
      clients.storageBox.withPriority(priority),
    ),
  };
};

export const defaultCloudDeps: CloudDeps = {
  providers: hetznerProjectProviders,
};
