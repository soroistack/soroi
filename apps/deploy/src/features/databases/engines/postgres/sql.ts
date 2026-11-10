// SQL the agent runs through psql. Every name and value goes through a quoting function here.
import {
  SENTINEL_SCHEMA,
  SENTINEL_TABLE,
} from "~/features/databases/agent-protocol";

const IDENTIFIER = /^[a-z_][a-z0-9_]{0,62}$/;

// Dokkr only creates lowercase names, so a valid name never needs case-sensitive quoting.
// Quoting still guards against reserved words.
export function quoteIdent(name: string) {
  if (!IDENTIFIER.test(name)) {
    throw new Error(`"${name}" is not a safe Postgres identifier.`);
  }
  return `"${name.replaceAll('"', '""')}"`;
}

// A standard SQL string literal. standard_conforming_strings is on since Postgres 9.1, so backslashes are plain.
export function quoteLiteral(value: string) {
  if (value.includes("\0")) {
    throw new Error("A Postgres string cannot contain a NUL byte.");
  }
  return `'${value.replaceAll("'", "''")}'`;
}

function assertVerifier(verifier: string) {
  if (
    !/^SCRAM-SHA-256\$\d+:[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/.test(
      verifier,
    )
  ) {
    throw new Error("The password must be a SCRAM-SHA-256 verifier.");
  }
}

export function roleExistsQuery(role: string) {
  return `SELECT count(*) FROM pg_roles WHERE rolname = ${quoteLiteral(role)}`;
}

export function databaseExistsQuery(database: string) {
  return `SELECT count(*) FROM pg_database WHERE datname = ${quoteLiteral(database)}`;
}

// Tenant roles are never superusers, so they cannot run COPY … PROGRAM or read the server's files.
export function createRoleStatement(input: {
  role: string;
  verifier: string;
  createDb: boolean;
  createRole: boolean;
}) {
  assertVerifier(input.verifier);
  const options = [
    "LOGIN",
    "NOSUPERUSER",
    "NOREPLICATION",
    "NOBYPASSRLS",
    input.createDb ? "CREATEDB" : "NOCREATEDB",
    input.createRole ? "CREATEROLE" : "NOCREATEROLE",
  ];
  return `CREATE ROLE ${quoteIdent(input.role)} WITH ${options.join(" ")} PASSWORD ${quoteLiteral(input.verifier)}`;
}

export function alterRolePasswordStatement(role: string, verifier: string) {
  assertVerifier(verifier);
  return `ALTER ROLE ${quoteIdent(role)} WITH PASSWORD ${quoteLiteral(verifier)}`;
}

// CREATE DATABASE cannot run inside a transaction block, so it is a statement of its own.
export function createDatabaseStatement(database: string, owner: string) {
  return `CREATE DATABASE ${quoteIdent(database)} OWNER ${quoteIdent(owner)}`;
}

export function revokePublicConnectStatement(database: string) {
  return `REVOKE ALL ON DATABASE ${quoteIdent(database)} FROM PUBLIC`;
}

export function grantDatabaseStatements(database: string, role: string) {
  return [
    `GRANT ALL PRIVILEGES ON DATABASE ${quoteIdent(database)} TO ${quoteIdent(role)}`,
  ];
}

// Runs inside the target database. Since Postgres 15 only the owner may create in the public schema.
export function grantSchemaStatements(role: string) {
  return [`GRANT ALL ON SCHEMA public TO ${quoteIdent(role)}`];
}

function utc(column: string) {
  return `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
}

const sentinel = `${quoteIdent(SENTINEL_SCHEMA)}.${quoteIdent(SENTINEL_TABLE)}`;

// The table the agent writes to every few minutes. Test restores check that it is gapless and intact.
export function sentinelSetupStatements() {
  return [
    `CREATE SCHEMA IF NOT EXISTS ${quoteIdent(SENTINEL_SCHEMA)}`,
    `REVOKE ALL ON SCHEMA ${quoteIdent(SENTINEL_SCHEMA)} FROM PUBLIC`,
    `CREATE TABLE IF NOT EXISTS ${sentinel} (seq bigint PRIMARY KEY, written_at timestamptz NOT NULL, payload text NOT NULL, checksum text NOT NULL)`,
  ];
}

export function sentinelInsertStatement() {
  return `INSERT INTO ${sentinel} (seq, written_at, payload, checksum) SELECT coalesce((SELECT max(seq) FROM ${sentinel}), 0) + 1, now(), p, md5(p) FROM (SELECT md5(random()::text) AS p) s RETURNING seq, ${utc("written_at")}`;
}

// One row: row count, highest seq, newest write, whether seq has no gaps, whether every checksum matches.
export function sentinelCheckQuery() {
  return `SELECT count(*), max(seq), ${utc("max(written_at)")}, coalesce(count(*) = max(seq), true), coalesce(bool_and(checksum = md5(payload)), true) FROM ${sentinel}`;
}

export function sentinelLatestQuery() {
  return `SELECT seq, ${utc("written_at")} FROM ${sentinel} ORDER BY seq DESC LIMIT 1`;
}

export const METRICS_QUERIES = {
  version: "SHOW server_version",
  inRecovery: "SELECT pg_is_in_recovery()",
  connections:
    "SELECT count(*) FROM pg_stat_activity WHERE backend_type = 'client backend'",
  maxConnections: "SHOW max_connections",
  databaseSizes:
    "SELECT datname, pg_database_size(datname) FROM pg_database WHERE datallowconn ORDER BY datname",
  archiver: `SELECT ${utc("last_archived_time")}, ${utc("last_failed_time")}, failed_count FROM pg_stat_archiver`,
  databases:
    "SELECT datname FROM pg_database WHERE datallowconn ORDER BY datname",
  // Exact counts of user tables, for the test-restore report. Run inside each database.
  userTables:
    "SELECT schemaname, relname FROM pg_stat_user_tables ORDER BY 1, 2 LIMIT 500",
} as const;

// Names come from the catalog and may hold any character, so they are quoted here, not validated.
export function countRowsQuery(schema: string, table: string) {
  return `SELECT count(*) FROM ${quoteCatalogName(schema)}.${quoteCatalogName(table)}`;
}

function quoteCatalogName(name: string) {
  if (name.includes("\0")) throw new Error("A name cannot contain a NUL byte.");
  return `"${name.replaceAll('"', '""')}"`;
}

// Package steps for a minor upgrade. The major version never changes.
export function minorUpgradeSteps(version: string) {
  if (!/^\d{2}$/.test(version))
    throw new Error(`Invalid Postgres version "${version}".`);
  return [
    ["apt-get", "update", "-q"],
    [
      "apt-get",
      "install",
      "-y",
      "-q",
      "--only-upgrade",
      `postgresql-${version}`,
      `postgresql-client-${version}`,
      "pgbackrest",
    ],
    ["pg_ctlcluster", version, "main", "restart"],
  ];
}
