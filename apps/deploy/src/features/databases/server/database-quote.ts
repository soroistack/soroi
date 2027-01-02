import type { QuoteLine } from "~/features/billing/server/service";
import type { DatabaseDeps } from "~/features/databases/server/provisioning";
import type { Server } from "~/providers/hetzner/resources/servers";
import { findLocation } from "~/features/locations/locations";
import { OFFSITE_RETENTION_DAYS } from "~/features/offsite-backups/offsite-backups";

function cityOf(location: string) {
  return findLocation(location)?.city ?? location;
}

// Billing reads the server env, and the operation registry imports this file.
const billing = () => import("~/features/billing/server/service");

export interface DatabaseQuote {
  // Lines Dokkr bills. The server line has kind "database_server", which counts toward the database quota.
  billed: QuoteLine[];
  // The full plan cost, with the backup storage line.
  lines: { label: string; monthlyCents: number }[];
  monthlyCents: number;
}

// Server + public IPs + data volume. Backup storage sits in Dokkr's own bucket and is included,
// because Object Storage has no price in the Hetzner /pricing API to quote it from.
export async function quoteDatabase(
  input: {
    serverType: string;
    location: string;
    volumeGb: number;
  },
  deps: DatabaseDeps,
): Promise<DatabaseQuote> {
  const { quoteServer, quoteVolume } = await billing();
  const server = await quoteServer(
    {
      serverType: input.serverType,
      location: input.location,
      primaryIpv4: true,
      primaryIpv6: true,
      backups: false,
    },
    deps.pricing,
  );
  const volume = await quoteVolume(
    { sizeGb: input.volumeGb, location: input.location },
    deps.pricing,
  );
  const billed = [...server.lines, ...volume.lines].map((line) =>
    line.kind === "server"
      ? {
          ...line,
          kind: "database_server" as const,
          label: `Database server ${input.serverType.toUpperCase()} in ${cityOf(input.location)}`,
        }
      : line.kind === "volume"
        ? {
            ...line,
            label: `${input.volumeGb} GB database volume in ${cityOf(input.location)}`,
          }
        : line,
  );
  const lines = [
    ...billed.map((line) => ({
      label: line.label,
      monthlyCents: line.monthlyCents,
    })),
    {
      label: `Backups: an encrypted, locked copy every night, kept ${OFFSITE_RETENTION_DAYS} days (included)`,
      monthlyCents: 0,
    },
  ];
  return {
    billed,
    lines,
    monthlyCents: lines.reduce((sum, line) => sum + line.monthlyCents, 0),
  };
}

// Billing keys: the database server bills under the server's own key, so the mirror sync
// closes it if the server disappears outside Dokkr.
export async function databaseUsageRefs(
  projectId: string,
  server: Server,
  volumeHetznerId: number | string,
) {
  const { serverUsageRefs } = await import("~/features/servers/server/service");
  const refs = serverUsageRefs(projectId, server);
  return {
    database_server: refs.server,
    primary_ipv4: refs.ipv4,
    primary_ipv6: refs.ipv6,
    volume: `${projectId}:volume:${volumeHetznerId}`,
  } as Record<string, string>;
}

export async function openDatabaseUsage(
  db: Parameters<Awaited<ReturnType<typeof billing>>["openUsage"]>[0],
  input: {
    workspaceId: string;
    projectId: string;
    server: Server;
    volumeHetznerId: number | string;
    quote: DatabaseQuote;
  },
) {
  const { openUsage } = await billing();
  const refs = await databaseUsageRefs(
    input.projectId,
    input.server,
    input.volumeHetznerId,
  );
  for (const line of input.quote.billed) {
    const resourceRef = refs[line.kind];
    if (!resourceRef) continue;
    await openUsage(db, { workspaceId: input.workspaceId, resourceRef, line });
  }
}

export async function closeDatabaseUsage(
  db: Parameters<Awaited<ReturnType<typeof billing>>["closeUsage"]>[0],
  input: {
    workspaceId: string;
    projectId: string;
    server: Server | null;
    serverHetznerId: string | null;
    volumeHetznerId: string | null;
  },
) {
  const { closeUsage } = await billing();
  const refs: string[] = [];
  if (input.server) {
    const all = await databaseUsageRefs(
      input.projectId,
      input.server,
      input.volumeHetznerId ?? "none",
    );
    refs.push(
      all.database_server ?? "",
      all.primary_ipv4 ?? "",
      all.primary_ipv6 ?? "",
    );
  } else if (input.serverHetznerId) {
    refs.push(`${input.projectId}:server:${input.serverHetznerId}`);
  }
  if (input.volumeHetznerId)
    refs.push(`${input.projectId}:volume:${input.volumeHetznerId}`);
  for (const resourceRef of refs) {
    if (resourceRef)
      await closeUsage(db, { workspaceId: input.workspaceId, resourceRef });
  }
}
