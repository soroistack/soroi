import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray } from "drizzle-orm";
import { AppServer } from "~/features/apps/server/schema";
import { getResource } from "~/features/cloud-resources/server/service";
import { diskUsage } from "~/features/servers/disk-usage";
import { generateToken, hashToken } from "~/platform/encryption";

export const APP_SERVER_BOOTSTRAP_TTL_MS = 6 * 60 * 60 * 1000;
// Placeholder sha256 when the agent is not built. Production refuses it.
const UNBUILT_AGENT_SHA = "0".repeat(64);

// The cloud-init for a new app server and the hash Dokkr keeps of its one-time bootstrap token.
// The token itself exists only in the user data Hetzner receives.
export async function prepareAppServer(input: {
  server: { memoryGb: number; cores: number };
  baseUrl?: string;
  agentSha256?: string | null;
}) {
  const { renderHostCloudInit } =
    await import("~/features/apps/engine/host-cloud-init");
  const bootstrapToken = generateToken("oap");
  const userData = renderHostCloudInit(
    await hostSetupInput({ ...input, bootstrapToken }),
  );
  return { userData, bootstrapTokenHash: hashToken(bootstrapToken) };
}

async function hostSetupInput(input: {
  server: { memoryGb: number };
  bootstrapToken: string;
  baseUrl?: string;
  agentSha256?: string | null;
}) {
  const { env } = await import("~/platform/env");
  const baseUrl = input.baseUrl ?? env.BASE_URL;
  const builtSha256 =
    input.agentSha256 === undefined
      ? ((
          await (
            await import("~/features/databases/server/agent-binary")
          ).agentBinaryFromEnv()
        )?.sha256 ?? null)
      : input.agentSha256;
  // A server would refuse the placeholder hash and never come up. Refuse before Hetzner bills it.
  if (!builtSha256 && env.APP_ENV === "production") {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "App servers are not available right now. Try again later.",
    });
  }
  return {
    dokkrBaseUrl: baseUrl,
    bootstrapToken: input.bootstrapToken,
    agentBinaryUrl: `${baseUrl}/api/agent/binary`,
    agentSha256: builtSha256 ?? UNBUILT_AGENT_SHA,
    // Swap as large as memory, up to 4 GB, so builds on small servers do not run out.
    swapMb: Math.min(4096, Math.round(input.server.memoryGb * 1024)),
  };
}

export async function registerAppServer(
  db: DbOrTx,
  input: {
    workspaceId: string;
    serverResourceId: string;
    bootstrapTokenHash: string;
    now: Date;
  },
) {
  const [row] = await db
    .insert(AppServer)
    .values({
      workspaceId: input.workspaceId,
      serverResourceId: input.serverResourceId,
      status: "provisioning",
      bootstrapTokenHash: input.bootstrapTokenHash,
      bootstrapExpiresAt: new Date(
        input.now.getTime() + APP_SERVER_BOOTSTRAP_TTL_MS,
      ),
    })
    .returning({ id: AppServer.id });
  if (!row) throw new Error("App server insert returned no row.");
  return row;
}

export async function findAppServer(
  db: DbOrTx,
  workspaceId: string,
  serverResourceId: string,
) {
  const [row] = await db
    .select()
    .from(AppServer)
    .where(
      and(
        eq(AppServer.workspaceId, workspaceId),
        eq(AppServer.serverResourceId, serverResourceId),
      ),
    );
  return row ?? null;
}

// The app server profile of each given server, by server ID.
export async function appServersByResource(
  db: DbOrTx,
  workspaceId: string,
  serverResourceIds: string[],
) {
  if (serverResourceIds.length === 0)
    return new Map<string, AppServerProfile>();
  const rows = await db
    .select({
      id: AppServer.id,
      serverResourceId: AppServer.serverResourceId,
      status: AppServer.status,
      statusMessage: AppServer.statusMessage,
      lastHeartbeatAt: AppServer.lastHeartbeatAt,
      latestMetrics: AppServer.latestMetrics,
    })
    .from(AppServer)
    .where(
      and(
        eq(AppServer.workspaceId, workspaceId),
        inArray(AppServer.serverResourceId, serverResourceIds),
      ),
    );
  return new Map(rows.map((row) => [row.serverResourceId, row]));
}

// The root disk of each app server, by server ID, from the agent's last report.
export async function appServerDiskByResource(
  db: DbOrTx,
  workspaceId: string,
  serverResourceIds: string[],
) {
  const profiles = await appServersByResource(
    db,
    workspaceId,
    serverResourceIds,
  );
  return new Map(
    [...profiles].map(([id, profile]) => [
      id,
      diskUsage(profile.latestMetrics),
    ]),
  );
}

export interface AppServerProfile {
  id: string;
  serverResourceId: string;
  status: (typeof AppServer.$inferSelect)["status"];
  statusMessage: string | null;
  lastHeartbeatAt: Date | null;
  latestMetrics: (typeof AppServer.$inferSelect)["latestMetrics"];
}

// A server of the workspace that has the app server profile. Apps run only there.
export async function requireAppServer(
  db: DbOrTx,
  workspaceId: string,
  serverId: string,
) {
  const server = await getResource(db, workspaceId, "server", serverId);
  if (!server) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Server not found." });
  }
  const appServer = await findAppServer(db, workspaceId, server.id);
  if (!appServer) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `Server "${server.name}" is not an app server. Apps run only on servers launched with "App server" turned on, which installs Docker, Caddy and the Soroi Deploy agent. Launch a new server with it, or pick another server.`,
    });
  }
  if (appServer.status === "failed") {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `App server "${server.name}" failed to set up${appServer.statusMessage ? `: ${appServer.statusMessage}` : "."} Launch a new app server.`,
    });
  }
  return { server, appServer };
}
