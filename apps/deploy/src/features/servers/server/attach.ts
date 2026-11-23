import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { getResource } from "~/features/cloud-resources/server/service";

// The command the person runs as root on their own server. Each call makes a new one-time token
// that works for 6 hours and replaces the previous one.
export async function issueAttachCommand(
  db: DbOrTx,
  input: { workspaceId: string; userId: string; serverId: string },
) {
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
        "This server needs no install command: its agent is connected, or Dokkr launched it.",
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
