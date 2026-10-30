import type {
  AgentMetrics,
  TestRestoreCheck,
} from "~/features/databases/agent-protocol";
import { sql } from "drizzle-orm";
import { index, pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "~/features/accounts/server/auth-schema";
import { HOST_COMMAND_TYPES } from "~/features/apps/apps";
import { AppServer } from "~/features/apps/server/schema";
import { CloudResource } from "~/features/cloud-resources/server/schema";
import { AGENT_COMMAND_TYPES } from "~/features/databases/agent-protocol";
import {
  AGENT_COMMAND_STATUSES,
  BACKUP_TYPES,
  DATABASE_ENGINES,
  DATABASE_STATUSES,
  RESTORE_STATUSES,
  TEST_RESTORE_STATUSES,
} from "~/features/databases/databases";
import { HetznerProject } from "~/features/project-pool/server/schema";
import { Workspace } from "~/features/workspaces/server/schema";

// A managed database: one Hetzner server with a data volume, run by the Orbit agent.
export const ManagedDatabase = pgTable(
  "managed_database",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "restrict" }),
    name: t.text().notNull(),
    engine: t.text({ enum: DATABASE_ENGINES }).notNull(),
    version: t.text().notNull(),
    status: t.text({ enum: DATABASE_STATUSES }).notNull(),
    // Why the status is what it is, e.g. the setup step that failed. Never holds secrets.
    statusMessage: t.text(),
    hetznerProjectId: t
      .uuid()
      .notNull()
      .references(() => HetznerProject.id, { onDelete: "restrict" }),
    location: t.text().notNull(),
    serverResourceId: t
      .uuid()
      .references(() => CloudResource.id, { onDelete: "set null" }),
    volumeResourceId: t
      .uuid()
      .references(() => CloudResource.id, { onDelete: "set null" }),
    networkResourceId: t
      .uuid()
      .references(() => CloudResource.id, { onDelete: "set null" }),
    firewallResourceId: t
      .uuid()
      .references(() => CloudResource.id, { onDelete: "set null" }),
    serverType: t.text().notNull(),
    volumeGb: t.integer().notNull(),
    publicAccess: t.boolean().notNull().default(false),
    allowedCidrs: t.jsonb().$type<string[]>().notNull().default([]),
    privateNetworkCidr: t.text(),
    // The private IP. Public access uses publicHost.
    host: t.text(),
    publicHost: t.text(),
    port: t.integer().notNull(),
    adminRole: t.text().notNull(),
    defaultDatabase: t.text().notNull(),
    encryptedBackupCipherPass: t.text().notNull(),
    backupBucket: t.text().notNull(),
    backupRepoPath: t.text().notNull(),
    backupRetentionDays: t.integer().notNull(),
    restoredFromId: t.uuid(),
    lastHeartbeatAt: t.timestamp({ withTimezone: true }),
    latestMetrics: t.jsonb().$type<AgentMetrics>(),
    setupState: t.text(),
    agentTokenHash: t.text(),
    bootstrapTokenHash: t.text(),
    bootstrapExpiresAt: t.timestamp({ withTimezone: true }),
    agentVersion: t.text(),
    agentSha256: t.text(),
    lastTestRestoreAt: t.timestamp({ withTimezone: true }),
    // Set on the old database after a switch-over. The reaper deletes it then.
    deleteAfter: t.timestamp({ withTimezone: true }),
    deletedAt: t.timestamp({ withTimezone: true }),
    backupsExpireAt: t.timestamp({ withTimezone: true }),
    backupsPurgedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  (table) => [
    index("managed_database_workspace_idx").on(table.workspaceId, table.status),
    uniqueIndex("managed_database_agent_token_idx")
      .on(table.agentTokenHash)
      .where(sql`${table.agentTokenHash} is not null`),
    uniqueIndex("managed_database_bootstrap_token_idx")
      .on(table.bootstrapTokenHash)
      .where(sql`${table.bootstrapTokenHash} is not null`),
    // Live databases have unique names per workspace. Deleted ones keep theirs for history.
    uniqueIndex("managed_database_name_idx")
      .on(table.workspaceId, table.name)
      .where(sql`${table.status} <> 'deleted'`),
  ],
);

// The backups pgBackRest reports, synced from the agent's heartbeats.
export const DatabaseBackup = pgTable(
  "database_backup",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    databaseId: t
      .uuid()
      .notNull()
      .references(() => ManagedDatabase.id, { onDelete: "cascade" }),
    label: t.text().notNull(),
    type: t.text({ enum: BACKUP_TYPES }).notNull(),
    startedAt: t.timestamp({ withTimezone: true }).notNull(),
    stoppedAt: t.timestamp({ withTimezone: true }).notNull(),
    sizeBytes: t.bigint({ mode: "number" }),
    repoSizeBytes: t.bigint({ mode: "number" }),
    walStart: t.text(),
    walStop: t.text(),
    error: t.boolean().notNull().default(false),
    // Set when pgBackRest no longer lists the backup, after retention expired it.
    expiredAt: t.timestamp({ withTimezone: true }),
    syncedAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    uniqueIndex("database_backup_label_idx").on(table.databaseId, table.label),
  ],
);

// A restore into a new database. Orbit never restores in place.
export const DatabaseRestore = pgTable(
  "database_restore",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    sourceDatabaseId: t
      .uuid()
      .notNull()
      .references(() => ManagedDatabase.id, { onDelete: "cascade" }),
    targetDatabaseId: t
      .uuid()
      .notNull()
      .references(() => ManagedDatabase.id, { onDelete: "cascade" }),
    targetType: t.text({ enum: ["latest", "time", "backup"] }).notNull(),
    targetTime: t.timestamp({ withTimezone: true }),
    backupLabel: t.text(),
    status: t.text({ enum: RESTORE_STATUSES }).notNull(),
    restoredBackup: t.text(),
    error: t.text(),
    switchedOverAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    finishedAt: t.timestamp({ withTimezone: true }),
  }),
  (table) => [index("database_restore_source_idx").on(table.sourceDatabaseId)],
);

// A weekly check that the backups restore: an Orbit-owned worker restores them and checks the copy.
export const DatabaseTestRestore = pgTable(
  "database_test_restore",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    databaseId: t
      .uuid()
      .notNull()
      .references(() => ManagedDatabase.id, { onDelete: "cascade" }),
    status: t.text({ enum: TEST_RESTORE_STATUSES }).notNull(),
    // The random point-in-time target. The latest state is always checked too.
    targetTime: t.timestamp({ withTimezone: true }),
    workerProjectId: t
      .uuid()
      .references(() => HetznerProject.id, { onDelete: "set null" }),
    workerResourceId: t
      .uuid()
      .references(() => CloudResource.id, { onDelete: "set null" }),
    bootstrapTokenHash: t.text(),
    bootstrapExpiresAt: t.timestamp({ withTimezone: true }),
    agentTokenHash: t.text(),
    lastHeartbeatAt: t.timestamp({ withTimezone: true }),
    // The latest test restore must reach at least this sentinel. Set from the heartbeat at schedule time.
    expectedMinSentinelSeq: t.integer(),
    checks: t.jsonb().$type<TestRestoreCheck[]>(),
    checkedTables: t.integer(),
    checkedRows: t.bigint({ mode: "number" }),
    error: t.text(),
    scheduledAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    startedAt: t.timestamp({ withTimezone: true }),
    finishedAt: t.timestamp({ withTimezone: true }),
    workerDeletedAt: t.timestamp({ withTimezone: true }),
  }),
  (table) => [
    index("database_test_restore_database_idx").on(
      table.databaseId,
      table.scheduledAt.desc(),
    ),
    uniqueIndex("database_test_restore_agent_token_idx")
      .on(table.agentTokenHash)
      .where(sql`${table.agentTokenHash} is not null`),
    uniqueIndex("database_test_restore_bootstrap_token_idx")
      .on(table.bootstrapTokenHash)
      .where(sql`${table.bootstrapTokenHash} is not null`),
  ],
);

// Commands for an agent. Secret payload fields are stored encrypted under "encrypted<Field>" keys.
export const AgentCommand = pgTable(
  "agent_command",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    databaseId: t
      .uuid()
      .references(() => ManagedDatabase.id, { onDelete: "cascade" }),
    // Set for commands to a test-restore worker instead of the database's own agent.
    testRestoreId: t
      .uuid()
      .references(() => DatabaseTestRestore.id, { onDelete: "cascade" }),
    // Set for host-protocol commands to an app server's agent.
    appServerId: t
      .uuid()
      .references(() => AppServer.id, { onDelete: "cascade" }),
    type: t
      .text({ enum: [...AGENT_COMMAND_TYPES, ...HOST_COMMAND_TYPES] })
      .notNull(),
    payload: t.jsonb().$type<Record<string, unknown>>().notNull(),
    status: t
      .text({ enum: AGENT_COMMAND_STATUSES })
      .notNull()
      .default("pending"),
    result: t.jsonb().$type<unknown>(),
    error: t.text(),
    // The plan that queued the command, for the UI's progress view.
    planId: t.uuid(),
    attempts: t.integer().notNull().default(0),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    sentAt: t.timestamp({ withTimezone: true }),
    finishedAt: t.timestamp({ withTimezone: true }),
  }),
  (table) => [
    index("agent_command_database_idx").on(
      table.databaseId,
      table.status,
      table.createdAt,
    ),
    index("agent_command_test_restore_idx").on(
      table.testRestoreId,
      table.status,
    ),
    index("agent_command_app_server_idx").on(
      table.appServerId,
      table.status,
      table.createdAt,
    ),
  ],
);

// A newly generated password, shown once to the person who asked for it.
export const DatabaseCredentialReveal = pgTable(
  "database_credential_reveal",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    databaseId: t
      .uuid()
      .notNull()
      .references(() => ManagedDatabase.id, { onDelete: "cascade" }),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    // The person who may reveal it. MCP and assistant plans reveal to the user behind them.
    userId: t.text().references(() => user.id, { onDelete: "cascade" }),
    role: t.text().notNull(),
    database: t.text().notNull(),
    // Cleared when revealed or expired.
    encryptedPassword: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    expiresAt: t.timestamp({ withTimezone: true }).notNull(),
    consumedAt: t.timestamp({ withTimezone: true }),
  }),
);
