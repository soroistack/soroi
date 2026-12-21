import type { HostSecurity } from "~/features/apps/host-protocol";
import type { AppServerRow } from "~/features/apps/server/host-agent";
import type { AuditEventInput } from "~/features/audit/server/service";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, isNull, lt } from "drizzle-orm";
import { silentAppServers } from "~/features/apps/server/operator-health";
import { AppServer } from "~/features/apps/server/schema";
import {
  recordEvents,
  SYSTEM_AUDIT_ACTOR,
} from "~/features/audit/server/service";
import { getResource } from "~/features/cloud-resources/server/service";
import { AGENT_BINARY_PATH } from "~/features/databases/engines/postgres/cloud-init";

export const AGENT_SILENT_AFTER_MS = 10 * 60 * 1000;
const UNEXPECTED_IP_ALERT_EVERY_MS = 60 * 60 * 1000;

function ipv6Prefix64(address: string) {
  const [head = "", tail] = address.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups =
    tail === undefined
      ? left
      : [
          ...left,
          ...Array<string>(8 - left.length - right.length).fill("0"),
          ...right,
        ];
  return groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16))
    .join(":");
}

// The agent may call from any address of the server's IPv6 /64, so IPv6 compares the network.
export function isServerAddress(
  ip: string,
  server: { ipv4: string | null; ipv6: string | null },
) {
  const address = ip.replace(/^::ffff:(?=\d+\.)/i, "");
  if (address.includes(".")) return address === server.ipv4;
  const network = server.ipv6?.split("/")[0];
  return (
    network !== undefined && ipv6Prefix64(address) === ipv6Prefix64(network)
  );
}

type SshLogin = HostSecurity["sshLogins"][number];

export function newSshLogins(logins: SshLogin[], lastAt: Date | null) {
  return logins
    .filter((login) => lastAt === null || new Date(login.at) > lastAt)
    .sort((a, b) => a.at.localeCompare(b.at));
}

// Null on the first report and when nothing changed. A self-update to the binary Dokkr serves
// changes the agent binary on purpose, so that change is no news.
export function securityFileChanges(
  before: Record<string, string> | null,
  after: Record<string, string>,
  servedAgentSha256: string | null,
) {
  if (before === null) return null;
  const changed = Object.keys(after).filter(
    (path) =>
      before[path] !== undefined &&
      before[path] !== after[path] &&
      !(path === AGENT_BINARY_PATH && after[path] === servedAgentSha256),
  );
  const added = Object.keys(after).filter((path) => before[path] === undefined);
  const removed = Object.keys(before).filter(
    (path) => after[path] === undefined,
  );
  if (changed.length + added.length + removed.length === 0) return null;
  return {
    ...(changed.length > 0 ? { changed } : {}),
    ...(added.length > 0 ? { added } : {}),
    ...(removed.length > 0 ? { removed } : {}),
  };
}

const sameHashes = (
  a: Record<string, string> | null,
  b: Record<string, string>,
) =>
  a !== null &&
  Object.keys(a).length === Object.keys(b).length &&
  Object.entries(b).every(([path, hash]) => a[path] === hash);

type ServerEvent = Pick<AuditEventInput, "type" | "details">;

// Runs on every call of a host agent. Records audit events, which send the security alerts.
// Never refuses the call: an alert is enough, and a refusal could cut off a server by mistake.
export async function watchHostAgent(
  db: DbOrTx,
  input: {
    server: AppServerRow;
    // The address Caddy saw. "unknown" without a proxy, e.g. in development.
    ip: string;
    security: HostSecurity | null;
    servedAgentSha256: string | null;
    now: Date;
  },
) {
  const { server, now } = input;
  const resource = await getResource(
    db,
    server.workspaceId,
    "server",
    server.serverResourceId,
  );
  if (!resource) return;
  const patch: Partial<typeof AppServer.$inferInsert> = {};
  const events: ServerEvent[] = [];

  if (server.agentSilentAt) {
    patch.agentSilentAt = null;
    events.push({
      type: "agent.reconnected",
      details: { silentSince: server.agentSilentAt.toISOString() },
    });
  }

  const known = { ipv4: resource.data.ipv4, ipv6: resource.data.ipv6 };
  if (
    input.ip !== "unknown" &&
    (known.ipv4 !== null || known.ipv6 !== null) &&
    !isServerAddress(input.ip, known) &&
    (server.unexpectedIpAt === null ||
      now.getTime() - server.unexpectedIpAt.getTime() >=
        UNEXPECTED_IP_ALERT_EVERY_MS)
  ) {
    patch.unexpectedIpAt = now;
    events.push({
      type: "agent.unexpected_ip",
      details: { ip: input.ip, serverIpv4: known.ipv4, serverIpv6: known.ipv6 },
    });
  }

  if (input.security) {
    const logins = newSshLogins(
      input.security.sshLogins,
      server.lastSshLoginAt,
    );
    const newest = logins.at(-1);
    if (newest) patch.lastSshLoginAt = new Date(newest.at);
    for (const login of logins) {
      events.push({ type: "server.ssh_login", details: login });
    }
    const files = input.security.files;
    if (files && !sameHashes(server.securityFiles, files)) {
      patch.securityFiles = files;
      const changes = securityFileChanges(
        server.securityFiles,
        files,
        input.servedAgentSha256,
      );
      if (changes) {
        events.push({
          type: "server.security_files_changed",
          details: changes,
        });
      }
    }
  }

  if (Object.keys(patch).length > 0) {
    await db.update(AppServer).set(patch).where(eq(AppServer.id, server.id));
  }
  await recordEvents(
    db,
    events.map((event) => ({
      ...event,
      workspaceId: server.workspaceId,
      actor: SYSTEM_AUDIT_ACTOR,
      subject: { type: "server", id: resource.id, label: resource.name },
    })),
  );
}

// One "went silent" event per silence. The agent's next call records that it is back.
export async function alertSilentAgents(db: DbOrTx, now: Date) {
  const before = new Date(now.getTime() - AGENT_SILENT_AFTER_MS);
  const silent = await silentAppServers(db, before);
  if (silent.length === 0) return 0;
  const marked = await db
    .update(AppServer)
    .set({ agentSilentAt: now })
    .where(
      and(
        inArray(
          AppServer.id,
          silent.map((row) => row.id),
        ),
        isNull(AppServer.agentSilentAt),
        lt(AppServer.lastHeartbeatAt, before),
      ),
    )
    .returning({ id: AppServer.id });
  const markedIds = new Set(marked.map((row) => row.id));
  await recordEvents(
    db,
    silent
      .filter((row) => markedIds.has(row.id))
      .map((row) => ({
        workspaceId: row.workspaceId,
        actor: SYSTEM_AUDIT_ACTOR,
        type: "agent.disconnected" as const,
        subject: {
          type: "server" as const,
          id: row.serverResourceId,
          label: row.name,
        },
        details: {
          lastHeartbeatAt: row.lastHeartbeatAt?.toISOString() ?? null,
        },
      })),
  );
  return marked.length;
}
