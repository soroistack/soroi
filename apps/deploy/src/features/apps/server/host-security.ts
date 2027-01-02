import type { HostSecurity } from "~/features/apps/host-protocol";
import type { AppServerRow } from "~/features/apps/server/host-agent";
import type { AuditEventInput } from "~/features/audit/server/service";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { silentAppServers } from "~/features/apps/server/operator-health";
import { AppServer } from "~/features/apps/server/schema";
import { AuditEvent } from "~/features/audit/server/schema";
import {
  recordEvents,
  SYSTEM_AUDIT_ACTOR,
} from "~/features/audit/server/service";
import { getResource } from "~/features/cloud-resources/server/service";
import { AGENT_BINARY_PATH } from "~/features/databases/engines/postgres/cloud-init";

export const AGENT_SILENT_AFTER_MS = 10 * 60 * 1000;

type SshLogin = HostSecurity["sshLogins"][number];
type SeenLogin = Pick<SshLogin, "key" | "from">;

// The deploy-release workflow logs in with this key, from another GitHub address each time.
const RELEASE_KEY =
  "ED25519 SHA256:ObMaOQe+PgThB3wAd60bZW6xLhW+WmYIcreKpgVI5SQ";

// Why a login is worth an email, or null for a key and address seen before.
export function sshLoginReason(login: SeenLogin, earlier: SeenLogin[]) {
  if (!login.key) return "without a key";
  const sameKey = earlier.filter((past) => past.key === login.key);
  if (sameKey.length === 0) return "with a new key";
  if (login.key === RELEASE_KEY) return null;
  return sameKey.some((past) => past.from === login.from)
    ? null
    : "from a new IP";
}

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

async function recordedSshLogins(db: DbOrTx, workspaceId: string) {
  return db
    .selectDistinct({
      key: sql<string | null>`${AuditEvent.details}->>'key'`,
      from: sql<string>`${AuditEvent.details}->>'from'`,
    })
    .from(AuditEvent)
    .where(
      and(
        eq(AuditEvent.workspaceId, workspaceId),
        eq(AuditEvent.type, "server.ssh_login"),
      ),
    );
}

type ServerEvent = Pick<AuditEventInput, "type" | "details">;

// Runs on every poll of a host agent. Records audit events, which send the security alerts.
export async function watchHostAgent(
  db: DbOrTx,
  input: {
    server: AppServerRow;
    security: HostSecurity | null;
    servedAgentSha256: string | null;
  },
) {
  const { server } = input;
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
      details: {
        silentSince: (
          server.lastHeartbeatAt ?? server.agentSilentAt
        ).toISOString(),
      },
    });
  }

  if (input.security) {
    const logins = newSshLogins(
      input.security.sshLogins,
      server.lastSshLoginAt,
    );
    const newest = logins.at(-1);
    if (newest) patch.lastSshLoginAt = new Date(newest.at);
    const earlier =
      logins.length > 0 ? await recordedSshLogins(db, server.workspaceId) : [];
    for (const login of logins) {
      const reason = sshLoginReason(login, earlier);
      events.push({
        type: "server.ssh_login",
        details: reason ? { ...login, reason } : login,
      });
      earlier.push({ key: login.key, from: login.from });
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
  const deployStartedAt = new Date(Date.now() - process.uptime() * 1000);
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
          // No server could report while Soroi Deploy itself was down.
          ...(row.lastHeartbeatAt && row.lastHeartbeatAt < deployStartedAt
            ? { deployStartedAt: deployStartedAt.toISOString() }
            : {}),
        },
      })),
  );
  return marked.length;
}
