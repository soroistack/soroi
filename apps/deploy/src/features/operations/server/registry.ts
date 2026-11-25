import type { OperationDefinition } from "~/features/operations/server/define-operation";
import { appDatabaseOperations } from "~/features/app-databases/server/operations";
import { appOperations } from "~/features/apps/server/operations";
import { bucketOperations } from "~/features/buckets/server/operations";
import { certificateOperations } from "~/features/certificates/server/operations";
import { databaseOperations } from "~/features/databases/server/operations";
import { dnsOperations } from "~/features/dns/server/operations";
import { domainOperations } from "~/features/domains/server/operations";
import { firewallOperations } from "~/features/firewalls/server/operations";
import { ipOperations } from "~/features/ips/server/operations";
import { loadBalancerOperations } from "~/features/load-balancers/server/operations";
import { networkOperations } from "~/features/networks/server/operations";
import { workspaceRename } from "~/features/operations/server/workspace-rename";
import { patchOperations } from "~/features/patching/server/operations";
import { placementGroupOperations } from "~/features/placement-groups/server/operations";
import { projectOperations } from "~/features/projects/server/operations";
import { serverOperations } from "~/features/servers/server/operations";
import { snapshotOperations } from "~/features/snapshots/server/operations";
import { sshKeyOperations } from "~/features/ssh-keys/server/operations";
import { storageBoxOperations } from "~/features/storage-boxes/server/operations";
import { volumeOperations } from "~/features/volumes/server/operations";

export type OperationRegistry = ReadonlyMap<string, OperationDefinition>;

export function createRegistry(operations: OperationDefinition[]) {
  const registry = new Map<string, OperationDefinition>();
  for (const operation of operations) {
    if (registry.has(operation.name)) {
      throw new Error(`Operation "${operation.name}" is registered twice.`);
    }
    registry.set(operation.name, operation);
  }
  return registry satisfies OperationRegistry;
}

// Every operation the UI, MCP and the assistant can run. Each feature adds its operations here.
export const operationRegistry: OperationRegistry = createRegistry([
  workspaceRename,
  sshKeyOperations.create,
  sshKeyOperations.remove,
  ...Object.values(serverOperations),
  ...Object.values(volumeOperations),
  ...Object.values(snapshotOperations),
  ...Object.values(placementGroupOperations),
  ...Object.values(networkOperations),
  ...Object.values(firewallOperations),
  ...Object.values(ipOperations),
  ...Object.values(databaseOperations),
  ...Object.values(dnsOperations),
  ...Object.values(domainOperations),
  ...Object.values(loadBalancerOperations),
  ...Object.values(certificateOperations),
  ...Object.values(storageBoxOperations),
  ...Object.values(appOperations),
  ...Object.values(appDatabaseOperations),
  ...Object.values(bucketOperations),
  ...Object.values(patchOperations),
  projectOperations.setup,
]);
