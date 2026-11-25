import type {
  CloudDeps,
  CloudResourceRow,
} from "~/features/cloud-resources/server/service";
import type { WorkspaceRow } from "~/features/operations/server/define-operation";
import type { DbOrTx } from "~/platform/db";
import type { Server } from "~/providers/hetzner/resources/servers";
import {
  isHetznerIdRecorded,
  LABEL_MANAGED,
  LABEL_SYSTEM,
  LABEL_WORKSPACE,
} from "~/features/cloud-resources/server/service";
import { isOwnServer } from "~/features/servers/servers";

const DOKKR_LABELS = [LABEL_MANAGED, LABEL_WORKSPACE, LABEL_SYSTEM];

// Why Dokkr cannot take over this cloud server, or null when it can.
export function adoptionRefusal(
  server: Pick<Server, "name" | "labels" | "serverType" | "firewallIds">,
  recorded: boolean,
) {
  const name = `Cloud server "${server.name}"`;
  if (recorded || DOKKR_LABELS.some((label) => label in server.labels)) {
    return `${name} already belongs to Dokkr.`;
  }
  if (server.serverType.architecture !== "x86") {
    return `${name} is Arm. App servers run on x86 only.`;
  }
  // Dokkr's three firewalls must fit next to them, and unknown rules would stay hidden.
  if (server.firewallIds.length > 0) {
    return `${name} has cloud firewalls. Remove them first.`;
  }
  return null;
}

// The unlabelled cloud server in the workspace's project with the own server's public IPv4.
export async function findAdoptionTarget(
  db: DbOrTx,
  workspace: Pick<WorkspaceRow, "hetznerProjectId">,
  own: CloudResourceRow<"server">,
  deps: CloudDeps,
): Promise<
  | { ok: true; server: Server; projectId: string }
  | { ok: false; message: string }
> {
  if (!isOwnServer(own.data)) {
    return {
      ok: false,
      message: `"${own.name}" is a cloud server in Dokkr already.`,
    };
  }
  const projectId = workspace.hetznerProjectId;
  const ipv4 = own.data.ipv4;
  const noMatch = {
    ok: false as const,
    message: `No cloud server with the IPv4 ${ipv4 ?? "of this server"} is in the workspace's cloud project.`,
  };
  if (!projectId || !ipv4) return noMatch;
  const { cloud } = await deps.providers(db, projectId, "interactive");
  const server = (await cloud.listServers()).find((item) => item.ipv4 === ipv4);
  if (!server) return noMatch;
  const recorded = await isHetznerIdRecorded(db, {
    projectId,
    kind: "server",
    hetznerId: String(server.id),
  });
  const refusal = adoptionRefusal(server, recorded);
  if (refusal) return { ok: false, message: refusal };
  return { ok: true, server, projectId };
}
