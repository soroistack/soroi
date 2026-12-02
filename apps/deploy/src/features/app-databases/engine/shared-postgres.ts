// Names, paths, config files and SQL of the shared Postgres on an app server. Pure functions.
// The host agent imports this file, so it stays free of server-only imports.
import { z } from "zod/v4";
import { DEFAULT_STANZA } from "~/features/databases/engines/postgres/pgbackrest";
import {
  quoteConf,
  renderPostgresConf,
} from "~/features/databases/engines/postgres/postgres-config";
import {
  createRoleStatement,
  quoteIdent,
  quoteLiteral,
} from "~/features/databases/engines/postgres/sql";

// Apps with a database reach Postgres by this container name on their own Docker network.
export const POSTGRES_CONTAINER = "dokkr-postgres";
export const RESTORE_CONTAINER = "dokkr-postgres-restore";
export const SHARED_POSTGRES_PORT = 5432;
// Published on the server's loopback only, so database apps reach it over their own SSH connection.
// Not 5432: servers that ran apps before Dokkr often have their own Postgres there.
export const SHARED_POSTGRES_HOST_PORT = 15432;
// The postgres user of the official Debian-based images. Host directories the containers write belong to it.
export const POSTGRES_UID = 999;
export const STANZA = DEFAULT_STANZA;
// The side container gets this much memory while a restored copy exists.
export const RESTORE_MEMORY_MB = 256;

export const POSTGRES_ROOT = "/var/lib/dokkr/postgres";
export const HOST_PATHS = {
  root: POSTGRES_ROOT,
  data: `${POSTGRES_ROOT}/data`,
  conf: `${POSTGRES_ROOT}/conf`,
  pgbackrest: `${POSTGRES_ROOT}/pgbackrest`,
  // The server socket. SSH tunnels forward a local port to it.
  socket: `${POSTGRES_ROOT}/run`,
  // pg_dump files on their way from the restored copy to the live instance.
  transfer: `${POSTGRES_ROOT}/transfer`,
  restoreData: `${POSTGRES_ROOT}/restore/data`,
  restoreConf: `${POSTGRES_ROOT}/restore/conf`,
} as const;

export const CONTAINER_PATHS = {
  data: "/var/lib/postgresql/data",
  conf: "/etc/dokkr-postgres",
  pgbackrest: "/etc/pgbackrest",
  socket: "/var/run/postgresql",
  transfer: "/var/lib/dokkr-transfer",
} as const;

export const PGBACKREST_CONFIG = `${CONTAINER_PATHS.pgbackrest}/pgbackrest.conf`;

// The repository path inside the server's own Storage Box sub-account. The sub-account sees only its home folder.
export const SHARED_REPO_PATH = "/postgres";

// The SFTP login of the repository. The agent writes these on the host; pgBackRest reads them in the containers.
const REPO_LOGIN_FILES = {
  privateKey: "repo-key",
  publicKey: "repo-key.pub",
  knownHosts: "known_hosts",
  // Which key version and account the installed key belongs to.
  state: "repo-key.state",
} as const;

export function repoLoginFiles(where: "host" | "container") {
  const dir =
    where === "host" ? HOST_PATHS.pgbackrest : CONTAINER_PATHS.pgbackrest;
  return {
    privateKey: `${dir}/${REPO_LOGIN_FILES.privateKey}`,
    publicKey: `${dir}/${REPO_LOGIN_FILES.publicKey}`,
    knownHosts: `${dir}/${REPO_LOGIN_FILES.knownHosts}`,
    state: `${dir}/${REPO_LOGIN_FILES.state}`,
  };
}

// known_hosts with only the pinned keys, for the host on its port. Any other key fails the connection.
export function renderKnownHosts(
  host: string,
  port: number,
  hostKeys: readonly string[],
) {
  if (!/^[a-z0-9.-]{1,253}$/.test(host)) throw new Error("Invalid host.");
  if (hostKeys.length === 0) throw new Error("No host keys to pin.");
  const name = port === 22 ? host : `[${host}]:${port}`;
  return `${hostKeys
    .map((key) => {
      if (!/^[a-z0-9-]+ [A-Za-z0-9+/]+={0,2}$/.test(key)) {
        throw new Error("Invalid host key.");
      }
      return `${name} ${key}`;
    })
    .join("\n")}\n`;
}
export const TUNNEL_SOCKET = `${HOST_PATHS.socket}/.s.PGSQL.${SHARED_POSTGRES_PORT}`;
export const CONTAINER_LABEL = "dokkr.postgres";
// Changes to the image recipe or the run settings recreate the container. The data stays.
export const SPEC_LABEL = "dokkr.postgres-spec";

export function postgresImage(version: string) {
  if (!/^\d{2}$/.test(version)) throw new Error("Invalid Postgres version.");
  return `dokkr/postgres:${version}`;
}

// The official image plus pgBackRest from the PGDG apt repository the image already trusts.
// Built once per server, so Dokkr needs no image registry.
export function imageRecipe(version: string) {
  if (!/^\d{2}$/.test(version)) throw new Error("Invalid Postgres version.");
  return `FROM postgres:${version}-bookworm
RUN apt-get update \\
 && apt-get install -y --no-install-recommends pgbackrest ca-certificates \\
 && rm -rf /var/lib/apt/lists/* \\
 && install -d -o postgres -g postgres -m 0750 /var/log/pgbackrest /var/spool/pgbackrest /tmp/pgbackrest
`;
}

function confLines(memoryMb: number, cores: number, archive: boolean) {
  return renderPostgresConf({
    memoryGb: memoryMb / 1024,
    cores,
    stanza: STANZA,
    archive,
    ssl: false,
    archiveConfigPath: PGBACKREST_CONFIG,
    extraLines: [
      `hba_file = ${quoteConf(`${CONTAINER_PATHS.conf}/pg_hba.conf`)}`,
      `unix_socket_directories = ${quoteConf(CONTAINER_PATHS.socket)}`,
      // A small instance on a shared disk: keep WAL short.
      "max_wal_size = 1GB",
      "min_wal_size = 80MB",
    ],
  });
}

export function renderSharedPostgresConf(input: {
  memoryMb: number;
  cores: number;
  archive: boolean;
}) {
  return `${confLines(input.memoryMb, input.cores, input.archive)}listen_addresses = '*'\n`;
}

// The restored copy never archives into the repository and listens on its socket only.
export function renderRestorePostgresConf(input: {
  memoryMb: number;
  cores: number;
}) {
  return `${confLines(input.memoryMb, input.cores, false)}listen_addresses = ''\n`;
}

// First match wins. The superuser logs in only over the socket, as the postgres OS user.
// "samenet" is every network the container is on: the "dokkr" network, where the loopback port
// arrives from the gateway, and the network of each app with a database. Those log in with a
// password. Postgres joins an app's network only for that app. SSH tunnels use the socket.
export function renderSharedPgHba() {
  const lines = [
    "# Managed by the Dokkr agent. Changes here are overwritten.",
    "# TYPE  DATABASE  USER      ADDRESS          METHOD",
    "local   all       postgres                   peer",
    "local   all       all                        scram-sha-256",
    "host    all       postgres  all              reject",
    "host    all       all       samenet          scram-sha-256",
    "host    all       all       all              reject",
  ];
  return `${lines.join("\n")}\n`;
}

export function renderRestorePgHba() {
  return `# Managed by the Dokkr agent.
local   all       postgres                   peer
local   all       all                        reject
host    all       all       all              reject
`;
}

// App roles own their database and nothing else: no superuser, no CREATEDB, no CREATEROLE.
export function createAppRoleStatement(role: string, verifier: string) {
  return createRoleStatement({
    role,
    verifier,
    createDb: false,
    createRole: false,
  });
}

// CREATE DATABASE runs on its own: it cannot run inside a transaction block.
export function createOwnedDatabaseStatement(database: string, owner: string) {
  return `CREATE DATABASE ${quoteIdent(database)} OWNER ${quoteIdent(owner)}`;
}

// Without this every role may connect to every database.
export function lockDatabaseStatement(database: string) {
  return `REVOKE ALL ON DATABASE ${quoteIdent(database)} FROM PUBLIC`;
}

// App roles cannot connect to the maintenance databases.
export const LOCK_DOWN_STATEMENTS = [
  "REVOKE ALL ON DATABASE postgres FROM PUBLIC",
  "REVOKE ALL ON DATABASE template1 FROM PUBLIC",
];

export function dropDatabaseStatement(database: string) {
  return `DROP DATABASE IF EXISTS ${quoteIdent(database)} WITH (FORCE)`;
}

export function dropRoleStatement(role: string) {
  return `DROP ROLE IF EXISTS ${quoteIdent(role)}`;
}

// Whether a role may get access to another app's database: "ok", "superuser" or "owner" (it owns a
// database, so it is an app's own role). No row: the role does not exist.
export function accessRoleStateQuery(role: string) {
  return `SELECT CASE WHEN r.rolsuper THEN 'superuser' WHEN EXISTS (SELECT 1 FROM pg_database d WHERE d.datdba = r.oid) THEN 'owner' ELSE 'ok' END FROM pg_roles r WHERE r.rolname = ${quoteLiteral(role)}`;
}

// A role made by hand may carry more rights than an app role. Access roles get the app role's.
export function limitAccessRoleStatement(role: string) {
  return `ALTER ROLE ${quoteIdent(role)} WITH LOGIN NOSUPERUSER NOREPLICATION NOBYPASSRLS NOCREATEDB NOCREATEROLE`;
}

export function grantDatabaseAccessStatement(
  database: string,
  role: string,
  allowCreate: boolean,
) {
  return `GRANT ${allowCreate ? "CONNECT, CREATE" : "CONNECT"} ON DATABASE ${quoteIdent(database)} TO ${quoteIdent(role)}`;
}

// Runs inside the shared database. The data stays: the database owner gets the role's schemas and
// tables. Then the role's grants there go.
export function releaseOwnedStatement(role: string, owner: string) {
  return `BEGIN; REASSIGN OWNED BY ${quoteIdent(role)} TO ${quoteIdent(owner)}; DROP OWNED BY ${quoteIdent(role)}; COMMIT`;
}

export function revokeDatabaseAccessStatement(database: string, role: string) {
  return `REVOKE ALL ON DATABASE ${quoteIdent(database)} FROM ${quoteIdent(role)}`;
}

export function endRoleSessionsStatement(role: string) {
  return `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = ${quoteLiteral(role)}`;
}

export function databaseSizeQuery(database: string) {
  return `SELECT pg_database_size(${quoteLiteral(database)})`;
}

function utc(column: string) {
  return `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
}

// One JSON row with everything the heartbeat reports.
export const POSTGRES_METRICS_QUERY = `SELECT json_build_object(
  'version', current_setting('server_version'),
  'maxConnections', current_setting('max_connections')::int,
  'connections', (SELECT count(*) FROM pg_stat_activity WHERE backend_type = 'client backend'),
  'databases', coalesce((SELECT json_agg(json_build_object('name', d.datname, 'sizeBytes', pg_database_size(d.datname), 'connections', (SELECT count(*) FROM pg_stat_activity a WHERE a.datname = d.datname AND a.backend_type = 'client backend')) ORDER BY d.datname) FROM pg_database d WHERE d.datallowconn AND d.datname NOT IN ('postgres', 'template1')), '[]'::json),
  'lastArchivedAt', (SELECT ${utc("last_archived_time")} FROM pg_stat_archiver),
  'lastFailedArchiveAt', (SELECT ${utc("last_failed_time")} FROM pg_stat_archiver)
)`.replaceAll("\n", " ");

// The databases apps made. An instance without any may be removed.
export const USER_DATABASES_QUERY =
  "SELECT datname FROM pg_database WHERE NOT datistemplate AND datname <> 'postgres' ORDER BY datname";

export const RESTORED_DATABASES_QUERY =
  "SELECT datname, pg_database_size(datname) FROM pg_database WHERE datallowconn AND datname NOT IN ('postgres', 'template1') ORDER BY datname";

const metricsRowSchema = z.object({
  version: z.string(),
  maxConnections: z.number().int().min(0),
  connections: z.number().int().min(0),
  databases: z.array(
    z.object({
      name: z.string().max(63),
      sizeBytes: z.number().min(0),
      connections: z.number().int().min(0),
    }),
  ),
  lastArchivedAt: z.string().nullable(),
  lastFailedArchiveAt: z.string().nullable(),
});

// Parses the row of POSTGRES_METRICS_QUERY. Null when it is not that row.
export function parsePostgresMetricsRow(text: string) {
  try {
    const parsed = metricsRowSchema.safeParse(JSON.parse(text.trim()));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
