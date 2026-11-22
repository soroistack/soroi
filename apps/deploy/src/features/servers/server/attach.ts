import type { WorkspaceRow } from "~/features/operations/server/define-operation";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  defaultCloudDeps,
  getResource,
  getWorkspaceCloud,
  LABEL_MANAGED,
} from "~/features/cloud-resources/server/service";
import { MAX_FIREWALLS_PER_SERVER } from "~/features/firewalls/firewalls";

// Servers in the owner's Hetzner project that Dokkr did not create, for "Attach a server".
// Everyone else gets an empty list: unlabelled servers in a pool project belong to no workspace.
export async function listAttachableServers(
  db: DbOrTx,
  input: { workspace: WorkspaceRow; userId: string },
  deps = defaultCloudDeps,
) {
  if (!(await mayAttachServers(db, input.userId))) return [];
  const cloud = await getWorkspaceCloud(db, input.workspace, deps);
  if (!cloud.ok) return [];
  const servers = await cloud.provider.listServers();
  return servers
    .filter((server) => server.labels[LABEL_MANAGED] !== "true")
    .map((server) => ({
      hetznerId: server.id,
      name: server.name,
      serverType: server.serverType.name,
      location: server.location,
      ipv4: server.ipv4,
      image: server.image?.name ?? null,
      problem:
        server.serverType.architecture !== "x86"
          ? "Runs on Arm. App servers need x86."
          : server.firewallIds.length > MAX_FIREWALLS_PER_SERVER - 3
            ? `Has ${server.firewallIds.length} firewalls. Remove some first.`
            : null,
    }));
}

// The command the owner runs as root on an attached server. Each call makes a new one-time token
// that works for 6 hours and replaces the previous one.
export async function issueAttachCommand(
  db: DbOrTx,
  input: { workspaceId: string; userId: string; serverId: string },
) {
  if (!(await mayAttachServers(db, input.userId))) return null;
  const server = await getResource(
    db,
    input.workspaceId,
    "server",
    input.serverId,
  );
  if (!server) return null;
  const { issueAttachToken } = await import("~/features/apps/server/service");
  const token = await issueAttachToken(db, {
    workspaceId: input.workspaceId,
    serverResourceId: server.id,
    now: new Date(),
  });
  if (!token) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "This server needs no install command: its agent is connected, or Dokkr created it.",
    });
  }
  const { recordEvent } = await import("~/features/audit/server/service");
  await recordEvent(db, {
    workspaceId: input.workspaceId,
    actor: { type: "user", id: input.userId, label: null },
    type: "app_server.install_command_created",
    subject: { type: "server", id: server.id, label: server.name },
  });
  const { env } = await import("~/platform/env");
  // No -f: the error replies are bash too, so the person sees why it stopped.
  const command = `curl -sSL -H "Authorization: Bearer ${token}" ${env.BASE_URL}/api/agent/install | bash`;
  return { command };
}

async function mayAttachServers(db: DbOrTx, userId: string) {
  const { includesPlatformOwner } =
    await import("~/features/accounts/server/service");
  return includesPlatformOwner(db, [userId]);
}
