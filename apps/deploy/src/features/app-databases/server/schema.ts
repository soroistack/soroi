import type { BackupEntry } from "~/features/databases/engines/postgres/pgbackrest";
import { sql } from "drizzle-orm";
import { index, pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import {
  APP_DATABASE_KINDS,
  APP_DATABASE_STATUSES,
  APP_POSTGRES_STATUSES,
  POSTGRES_RESTORE_STATUSES,
} from "~/features/app-databases/app-databases";
import { App, AppServer } from "~/features/apps/server/schema";
import { BackupAccount } from "~/features/backup-boxes/server/schema";
import { CloudResource } from "~/features/cloud-resources/server/schema";
import { Workspace } from "~/features/workspaces/server/schema";

// The shared Postgres container of one app server. Free: it uses the server the workspace pays for.
export const AppPostgres = pgTable(
  "app_postgres",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    appServerId: t
      .uuid()
      .notNull()
      .unique()
      .references(() => AppServer.id, { onDelete: "cascade" }),
    serverResourceId: t
      .uuid()
      .references(() => CloudResource.id, { onDelete: "set null" }),
    version: t.text().notNull(),
    memoryMb: t.integer().notNull(),
    status: t.text({ enum: APP_POSTGRES_STATUSES }).notNull(),
    // Why the status is what it is. Never holds secrets.
    statusMessage: t.text(),
    // What Postgres reports, e.g. "17.2 (Debian 17.2-1.pgdg120+1)".
    serverVersion: t.text(),
    encryptedBackupCipherPass: t.text().notNull(),
    // The server's own Storage Box sub-account. Null: no backups, and WAL is not archived.
    backupAccountId: t
      .uuid()
      .references(() => BackupAccount.id, { onDelete: "set null" }),
    // Inside the sub-account's home folder.
    backupRepoPath: t.text().notNull(),
    backupRetentionDays: t.integer().notNull(),
    // Parsed from `pgbackrest info`, which the agent sends every few minutes.
    backups: t.jsonb().$type<BackupEntry[]>().notNull().default([]),
    backupsSyncedAt: t.timestamp({ withTimezone: true }),
    // When Dokkr last queued a backup. The schedule waits for it before queueing another.
    backupQueuedAt: t.timestamp({ withTimezone: true }),
    lastArchivedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  (table) => [index("app_postgres_workspace_idx").on(table.workspaceId)],
);

// One database and role per app on the shared Postgres, plus copies restored from backups.
export const AppDatabase = pgTable(
  "app_database",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    instanceId: t
      .uuid()
      .notNull()
      .references(() => AppPostgres.id, { onDelete: "cascade" }),
    appId: t.uuid().references(() => App.id, { onDelete: "set null" }),
    kind: t.text({ enum: APP_DATABASE_KINDS }).notNull(),
    name: t.text().notNull(),
    role: t.text().notNull(),
    // The app role's password. Copies share their app's role, so they have none.
    encryptedPassword: t.text(),
    status: t.text({ enum: APP_DATABASE_STATUSES }).notNull(),
    statusMessage: t.text(),
    sizeBytes: t.bigint({ mode: "number" }),
    // Copies: the restore they came from and the database they copy.
    restoreId: t.uuid(),
    copiedFrom: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    deletedAt: t.timestamp({ withTimezone: true }),
  }),
  (table) => [
    uniqueIndex("app_database_name_idx")
      .on(table.instanceId, table.name)
      .where(sql`${table.status} <> 'deleted'`),
    // One own database per app.
    uniqueIndex("app_database_app_idx")
      .on(table.appId)
      .where(sql`${table.kind} = 'app' and ${table.status} <> 'deleted'`),
    index("app_database_workspace_idx").on(table.workspaceId),
  ],
);

// A restored copy of a server's backups in the side container dokkr-postgres-restore.
// An app's role in another app's database (share_app_database). The role owns nothing there:
// the owning app grants table rights. Postgres role names are global per instance.
export const AppDatabaseAccess = pgTable(
  "app_database_access",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    instanceId: t
      .uuid()
      .notNull()
      .references(() => AppPostgres.id, { onDelete: "cascade" }),
    databaseId: t
      .uuid()
      .notNull()
      .references(() => AppDatabase.id, { onDelete: "cascade" }),
    // The app that connects. Its env holds the URL under envKey.
    appId: t.uuid().references(() => App.id, { onDelete: "set null" }),
    role: t.text().notNull(),
    envKey: t.text().notNull(),
    allowCreate: t.boolean().notNull(),
    encryptedPassword: t.text(),
    status: t.text({ enum: APP_DATABASE_STATUSES }).notNull(),
    statusMessage: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    deletedAt: t.timestamp({ withTimezone: true }),
  }),
  (table) => [
    uniqueIndex("app_database_access_role_idx")
      .on(table.instanceId, table.role)
      .where(sql`${table.status} <> 'deleted'`),
    uniqueIndex("app_database_access_app_idx")
      .on(table.appId, table.databaseId)
      .where(sql`${table.status} <> 'deleted'`),
    index("app_database_access_workspace_idx").on(table.workspaceId),
  ],
);

export const AppPostgresRestore = pgTable(
  "app_postgres_restore",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    instanceId: t
      .uuid()
      .notNull()
      .references(() => AppPostgres.id, { onDelete: "cascade" }),
    status: t.text({ enum: POSTGRES_RESTORE_STATUSES }).notNull(),
    targetType: t.text({ enum: ["latest", "time", "backup"] }).notNull(),
    targetTime: t.timestamp({ withTimezone: true }),
    backupLabel: t.text(),
    restoredBackup: t.text(),
    databases: t
      .jsonb()
      .$type<{ name: string; sizeBytes: number }[]>()
      .notNull()
      .default([]),
    error: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    readyAt: t.timestamp({ withTimezone: true }),
    droppedAt: t.timestamp({ withTimezone: true }),
  }),
  (table) => [
    index("app_postgres_restore_instance_idx").on(
      table.instanceId,
      table.createdAt.desc(),
    ),
    // One side container per server.
    uniqueIndex("app_postgres_restore_open_idx")
      .on(table.instanceId)
      .where(sql`${table.status} in ('restoring', 'ready', 'dropping')`),
  ],
);

// A new password, shown once to the person who asked for it, then deleted.
export const AppDatabaseReveal = pgTable("app_database_reveal", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  appDatabaseId: t
    .uuid()
    .notNull()
    .references(() => AppDatabase.id, { onDelete: "cascade" }),
  workspaceId: t
    .uuid()
    .notNull()
    .references(() => Workspace.id, { onDelete: "cascade" }),
  // MCP and assistant plans reveal to the user behind them.
  userId: t.text(),
  // Cleared when revealed.
  encryptedPassword: t.text(),
  createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  expiresAt: t.timestamp({ withTimezone: true }).notNull(),
  consumedAt: t.timestamp({ withTimezone: true }),
}));
