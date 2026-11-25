import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, gt, inArray, isNotNull, isNull } from "drizzle-orm";
import { AppServer } from "~/features/apps/server/schema";
import { getResource } from "~/features/cloud-resources/server/service";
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

// The install script for a server Dokkr did not create. The bootstrap token in the request is
// the only key: it must belong to an app server whose agent has not connected yet.
export async function attachInstallScript(
  db: DbOrTx,
  input: {
    bootstrapToken: string;
    now: Date;
    baseUrl?: string;
    agentSha256?: string | null;
  },
) {
  const [row] = await db
    .select({
      workspaceId: AppServer.workspaceId,
      serverResourceId: AppServer.serverResourceId,
    })
    .from(AppServer)
    .where(
      and(
        eq(AppServer.bootstrapTokenHash, hashToken(input.bootstrapToken)),
        gt(AppServer.bootstrapExpiresAt, input.now),
      ),
    );
  if (!row) return null;
  const server = await getResource(
    db,
    row.workspaceId,
    "server",
    row.serverResourceId,
  );
  if (!server) return null;
  const { renderHostInstallScript } =
    await import("~/features/apps/engine/host-cloud-init");
  return renderHostInstallScript(
    await hostSetupInput({
      // An own server reports its memory only once the agent runs. 2 GB of swap until then.
      server: { memoryGb: server.data.serverType.memoryGb || 2 },
      bootstrapToken: input.bootstrapToken,
      baseUrl: input.baseUrl,
      agentSha256: input.agentSha256,
    }),
  );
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
    orbitBaseUrl: baseUrl,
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
    attached?: boolean;
  },
) {
  const [row] = await db
    .insert(AppServer)
    .values({
      workspaceId: input.workspaceId,
      serverResourceId: input.serverResourceId,
      attached: input.attached ?? false,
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

// A new one-time token for the install command of an attached server whose agent has not
// connected yet. It replaces the previous token, so only the newest command works. Servers Dokkr
// created are left alone: their token is in their cloud-init.
export async function issueAttachToken(
  db: DbOrTx,
  input: { workspaceId: string; serverResourceId: string; now: Date },
) {
  const token = generateToken("oap");
  const [row] = await db
    .update(AppServer)
    .set({
      bootstrapTokenHash: hashToken(token),
      bootstrapExpiresAt: new Date(
        input.now.getTime() + APP_SERVER_BOOTSTRAP_TTL_MS,
      ),
    })
    .where(
      and(
        eq(AppServer.workspaceId, input.workspaceId),
        eq(AppServer.serverResourceId, input.serverResourceId),
        eq(AppServer.attached, true),
        isNull(AppServer.agentTokenHash),
      ),
    )
    .returning({ id: AppServer.id });
  return row ? token : null;
}

// Cuts an app server off: its agent token and any unused install token stop working.
export async function revokeAppServer(
  db: DbOrTx,
  input: { workspaceId: string; serverResourceId: string },
) {
  await db
    .update(AppServer)
    .set({
      agentTokenHash: null,
      bootstrapTokenHash: null,
      bootstrapExpiresAt: null,
      status: "failed",
      statusMessage: "Removed from Dokkr.",
    })
    .where(
      and(
        eq(AppServer.workspaceId, input.workspaceId),
        eq(AppServer.serverResourceId, input.serverResourceId),
      ),
    );
}

// An own server became a cloud server that Dokkr manages. The cloud API reports its size from
// now on, not the agent. The agent token and the command queue stay, so the agent keeps polling.
export async function markAppServerLinked(
  db: DbOrTx,
  input: { workspaceId: string; serverResourceId: string },
) {
  const [row] = await db
    .update(AppServer)
    .set({
      attached: false,
      bootstrapTokenHash: null,
      bootstrapExpiresAt: null,
    })
    .where(
      and(
        eq(AppServer.workspaceId, input.workspaceId),
        eq(AppServer.serverResourceId, input.serverResourceId),
        eq(AppServer.attached, true),
        isNotNull(AppServer.agentTokenHash),
      ),
    )
    .returning({ id: AppServer.id });
  return row ?? null;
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
      message: `Server "${server.name}" is not an app server. Apps run only on servers launched with "App server" turned on, which installs Docker, Caddy and the Dokkr agent. Launch a new server with it, or pick another server.`,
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
