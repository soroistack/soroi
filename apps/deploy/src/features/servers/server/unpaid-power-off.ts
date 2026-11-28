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
import { getWorkspaceRow } from "~/features/workspaces/server/service";

// Statuses that need no power-off. A server that is stopping or being deleted is left alone.
const SETTLED_STATUSES = new Set(["off", "stopping", "deleting"]);

export type PowerOffWorkspace = NonNullable<
  Awaited<ReturnType<typeof getWorkspaceRow>>
>;

interface PowerOffDeps {
  cloud?: ServerDeps;
  operations?: OperationsDeps;
}

// True when Dokkr powered the server off. False when it was off already or is gone.
async function powerOffServer(
  db: DbOrTx,
  workspace: PowerOffWorkspace,
  row: CloudResourceRow<"server">,
  deps: PowerOffDeps,
) {
  const cloud = deps.cloud ?? defaultCloudDeps;
  // The mirror can lag behind, so Dokkr reads the live status first.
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
      workspace,
      actor: { type: "system" },
      operation: "server.power",
      input: { id: row.id, command: "poweroff" },
    },
    deps.operations ?? defaultOperationsDeps,
  );
  if (result.ok && "execution" in result && result.execution.ok) return true;
  throw new Error("The power-off plan did not run.", { cause: result });
}

// Powers off every running server of one workspace. Each power-off runs as a system plan through
// the operations engine, so the audit log shows it. Running it again changes nothing.
export async function powerOffWorkspaceServers(
  db: DbOrTx,
  workspace: PowerOffWorkspace,
  deps: PowerOffDeps = {},
) {
  const poweredOff: string[] = [];
  const failed: string[] = [];
  for (const row of await listResources(db, workspace.id, "server")) {
    try {
      if (await powerOffServer(db, workspace, row, deps))
        poweredOff.push(row.id);
    } catch (error) {
      console.error(`Power-off of server ${row.id} failed`, error);
      failed.push(row.id);
    }
  }
  return { poweredOff, failed };
}

// Powers off every running server of workspaces with an invoice unpaid for 14 days or more.
export async function powerOffUnpaidServers(
  db: DbOrTx,
  deps: PowerOffDeps = {},
) {
  const poweredOff: string[] = [];
  const failed: string[] = [];
  for (const workspaceId of await workspacesDueForPowerOff(db)) {
    const workspace = await getWorkspaceRow(db, workspaceId);
    if (!workspace) continue;
    const result = await powerOffWorkspaceServers(db, workspace, deps);
    poweredOff.push(...result.poweredOff);
    failed.push(...result.failed);
  }
  return { poweredOff, failed };
}
