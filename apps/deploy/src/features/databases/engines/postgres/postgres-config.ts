// postgresql.conf, pg_hba.conf and listen_addresses for a managed Postgres server. Pure functions.
import { archiveCommand } from "~/features/databases/engines/postgres/pgbackrest";
import { parseCidr, rangeHasIp, toRange } from "~/features/networks/ip-ranges";

const MB = 1024 * 1024;
// Postgres archives a WAL segment at least this often, so point-in-time restores stay current.
const ARCHIVE_TIMEOUT_SECONDS = 300;

function mb(bytes: number) {
  return `${Math.max(1, Math.floor(bytes / MB))}MB`;
}

// Common starting values for a dedicated database server. The OS keeps a quarter of RAM for its page cache.
export function memorySettings(memoryGb: number) {
  const ram = memoryGb * 1024 * MB;
  const maxConnections = memoryGb >= 16 ? 300 : memoryGb >= 8 ? 200 : 100;
  return {
    maxConnections,
    sharedBuffers: mb(ram * 0.25),
    effectiveCacheSize: mb(ram * 0.75),
    maintenanceWorkMem: mb(Math.min(ram / 16, 2048 * MB)),
    workMem: mb(Math.max(4 * MB, (ram * 0.25) / maxConnections)),
    maxWalSize: memoryGb >= 8 ? "4GB" : "2GB",
  };
}

export function quoteConf(value: string) {
  if (/[\r\n\0]/.test(value)) throw new Error("Unsafe postgresql.conf value.");
  return `'${value.replaceAll("'", "''")}'`;
}

export const TLS_CERT_FILE = "/etc/postgresql-tls/server.crt";
export const TLS_KEY_FILE = "/etc/postgresql-tls/server.key";

export function renderPostgresConf(input: {
  memoryGb: number;
  cores: number;
  stanza: string;
  // Managed databases have nightly copies instead of a WAL archive.
  archive: boolean;
  // Off for the shared Postgres on an app server: it is reachable only on the host's Docker network.
  ssl?: boolean;
  archiveConfigPath?: string;
  // Appended last. Postgres uses the last value of a setting, so these can override.
  extraLines?: string[];
}) {
  const memory = memorySettings(input.memoryGb);
  const workers = Math.max(2, input.cores);
  const lines = [
    "# Managed by Dokkr. Changes here are overwritten.",
    `max_connections = ${memory.maxConnections}`,
    `shared_buffers = ${memory.sharedBuffers}`,
    `effective_cache_size = ${memory.effectiveCacheSize}`,
    `maintenance_work_mem = ${memory.maintenanceWorkMem}`,
    `work_mem = ${memory.workMem}`,
    `max_wal_size = ${memory.maxWalSize}`,
    "min_wal_size = 256MB",
    "checkpoint_completion_target = 0.9",
    "random_page_cost = 1.1",
    "effective_io_concurrency = 200",
    `max_worker_processes = ${workers}`,
    `max_parallel_workers = ${workers}`,
    `max_parallel_workers_per_gather = ${Math.max(1, Math.floor(workers / 2))}`,
    ...(input.ssl === false
      ? ["ssl = off"]
      : [
          "ssl = on",
          `ssl_cert_file = ${quoteConf(TLS_CERT_FILE)}`,
          `ssl_key_file = ${quoteConf(TLS_KEY_FILE)}`,
          "ssl_min_protocol_version = 'TLSv1.2'",
        ]),
    "password_encryption = 'scram-sha-256'",
    "wal_level = replica",
    `archive_mode = ${input.archive ? "on" : "off"}`,
    `archive_command = ${quoteConf(input.archive ? archiveCommand(input.stanza, input.archiveConfigPath) : "/bin/true")}`,
    `archive_timeout = ${ARCHIVE_TIMEOUT_SECONDS}`,
    "max_wal_senders = 3",
    "log_line_prefix = '%m [%p] %q%u@%d '",
    "log_connections = on",
    "log_disconnections = on",
    "log_min_duration_statement = 1000",
    "shared_preload_libraries = 'pg_stat_statements'",
    ...(input.extraLines ?? []),
  ];
  return `${lines.join("\n")}\n`;
}

function assertCidr(cidr: string) {
  const parsed = parseCidr(cidr);
  if (!parsed.ok) throw new Error(parsed.reason);
  return cidr;
}

// First match wins. The postgres superuser logs in only over the local socket.
export function renderPgHba(input: {
  privateNetworkCidr: string | null;
  publicAccess: boolean;
  allowedCidrs: string[];
}) {
  const lines = [
    "# Managed by Dokkr. Changes here are overwritten.",
    "# TYPE    DATABASE  USER      ADDRESS          METHOD",
    "local     all       postgres                   peer",
    "local     all       all                        reject",
    "host      all       postgres  0.0.0.0/0        reject",
    "host      all       postgres  ::/0             reject",
    "hostnossl all       all       0.0.0.0/0        reject",
    "hostnossl all       all       ::/0             reject",
  ];
  const sources = [
    ...(input.privateNetworkCidr ? [input.privateNetworkCidr] : []),
    ...(input.publicAccess ? input.allowedCidrs : []),
  ];
  for (const cidr of new Set(sources)) {
    lines.push(
      `hostssl   all       all       ${assertCidr(cidr)}  scram-sha-256`,
    );
  }
  lines.push(
    "host      all       all       0.0.0.0/0        reject",
    "host      all       all       ::/0             reject",
  );
  return `${lines.join("\n")}\n`;
}

// The addresses Postgres listens on: localhost, the private network IP, and public IPs only with public access.
export function listenAddresses(input: {
  addresses: { address: string; family: "IPv4" | "IPv6"; internal: boolean }[];
  privateNetworkCidr: string | null;
  publicAccess: boolean;
}) {
  const range = input.privateNetworkCidr
    ? toRange(input.privateNetworkCidr)
    : null;
  const result = ["localhost"];
  for (const entry of input.addresses) {
    if (entry.internal) continue;
    if (
      entry.family === "IPv6" &&
      entry.address.toLowerCase().startsWith("fe80")
    )
      continue;
    const isPrivate = range !== null && rangeHasIp(range, entry.address);
    if (isPrivate || input.publicAccess) result.push(entry.address);
  }
  return [...new Set(result)];
}

export function renderListenConf(addresses: string[]) {
  for (const address of addresses) {
    if (!/^[0-9a-fA-F.:]+$|^localhost$/.test(address)) {
      throw new Error(`Invalid listen address "${address}".`);
    }
  }
  return `# Managed by the Dokkr agent.\nlisten_addresses = ${quoteConf(addresses.join(","))}\n`;
}

// ufw rules: Postgres from the private network, and from the allowlist only with public access. Nothing else, not even SSH.
export function ufwRuleArgs(input: {
  privateNetworkCidr: string | null;
  publicAccess: boolean;
  allowedCidrs: string[];
  port: number;
}) {
  const sources = [
    ...(input.privateNetworkCidr ? [input.privateNetworkCidr] : []),
    ...(input.publicAccess ? input.allowedCidrs : []),
  ];
  return [...new Set(sources)].map((cidr) => [
    "allow",
    "from",
    assertCidr(cidr),
    "to",
    "any",
    "port",
    String(input.port),
    "proto",
    "tcp",
  ]);
}
