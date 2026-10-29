import type { CloudResourceRow } from "~/features/cloud-resources/server/service";
import type { OperationsDeps } from "~/features/operations/server/service";
import type { ServerDeps } from "~/features/servers/server/operations";
import type { DbOrTx } from "~/platform/db";
import { workspacesDueForPowerOff } from "~/features/billing/server/service";
import {
  defaultCloudDeps,
  listResources,
  updateResourceData,
} from "~/features/cloud-resources/server/service";
import {
  defaultOperationsDeps,
  runOperation,
} from "~/features/operations/server/service";
import { getWorkspace } from "~/features/workspaces/server/service";

// Statuses that need no power-off. A server that is stopping or being deleted is left alone.
const SETTLED_STATUSES = new Set(["off", "stopping", "deleting"]);

// Powers off every running server of workspaces with an invoice unpaid for 14 days or more.
// Each power-off runs as a system plan, so the audit log shows it. Running it again changes nothing.
export async function powerOffUnpaidServers(
  db: DbOrTx,
  deps: { cloud?: ServerDeps; operations?: OperationsDeps } = {},
) {
  const cloud = deps.cloud ?? defaultCloudDeps;
  const poweredOff: string[] = [];

  // True when Orbit powered the server off. False when it was off already or is gone.
  async function powerOff(
    workspace: NonNullable<Awaited<ReturnType<typeof getWorkspace>>>,
    row: CloudResourceRow<"server">,
  ) {
    // The mirror can lag behind, so Orbit reads the live status first.
    const { cloud: provider } = await cloud.providers(
      db,
      row.hetznerProjectId,
      "background",
    );
    const live = await provider.getServer(Number(row.hetznerId));
    if (!live) return false;
    await updateResourceData(db, { id: row.id, kind: "server", data: live });
    if (SETTLED_STATUSES.has(live.status)) return false;
    const result = await runOperation(
      db,
      {
        // The engine does not read updatedAt.
        workspace: { ...workspace, updatedAt: workspace.createdAt },
        actor: { type: "system" },
        operation: "server.power",
        input: { id: row.id, command: "poweroff" },
      },
      deps.operations ?? defaultOperationsDeps,
    );
    if (result.ok && "execution" in result && result.execution.ok) return true;
    throw new Error("The power-off plan did not run.", { cause: result });
  }

  const failed: string[] = [];
  for (const workspaceId of await workspacesDueForPowerOff(db)) {
    const workspace = await getWorkspace(db, workspaceId);
    if (!workspace) continue;
    const servers = await listResources(db, workspaceId, "server");
    for (const row of servers) {
      try {
        if (await powerOff(workspace, row)) poweredOff.push(row.id);
      } catch (error) {
        console.error(`Unpaid power-off of server ${row.id} failed`, error);
        failed.push(row.id);
      }
    }
  }
  return { poweredOff, failed };
}
