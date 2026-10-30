import { sql } from "drizzle-orm";
import { index, pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { BACKUP_ACCOUNT_STATUSES } from "~/features/backup-boxes/backup-boxes";
import { HetznerProject } from "~/features/project-pool/server/schema";

// A Storage Box in one of Orbit's "backups" projects. Orbit pays for it. It holds no tenant
// resource itself: each app server gets a sub-account in it (backup_account).
export const BackupBox = pgTable(
  "backup_box",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    hetznerProjectId: t
      .uuid()
      .notNull()
      .references(() => HetznerProject.id, { onDelete: "restrict" }),
    hetznerId: t.integer().notNull(),
    name: t.text().notNull(),
    location: t.text().notNull(),
    // uXXXXX.your-storagebox.de
    host: t.text().notNull(),
    capacityBytes: t.bigint({ mode: "number" }).notNull(),
    usedBytes: t.bigint({ mode: "number" }).notNull().default(0),
    subaccountLimit: t.integer().notNull(),
    // Sub-accounts Orbit placed here, plus any that existed when the box was registered.
    subaccountCount: t.integer().notNull().default(0),
    // OpenSSH host key lines. Agents pin them; a box without keys takes no accounts.
    hostKeys: t.jsonb().$type<string[]>().notNull().default([]),
    acceptsAccounts: t.boolean().notNull().default(true),
    snapshotPlanEnabled: t.boolean().notNull().default(false),
    statsSyncedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  (table) => [
    uniqueIndex("backup_box_hetzner_idx").on(
      table.hetznerProjectId,
      table.hetznerId,
    ),
  ],
);

// One Storage Box sub-account per app server. Its home folder holds that server's pgBackRest
// repository and nothing else. The row outlives the server until the purge job deletes the sub-account.
export const BackupAccount = pgTable(
  "backup_account",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    boxId: t
      .uuid()
      .notNull()
      .references(() => BackupBox.id, { onDelete: "restrict" }),
    // No foreign keys: the account must stay until its purge, after the server and workspace are gone.
    appServerId: t.uuid().notNull(),
    workspaceId: t.uuid().notNull(),
    hetznerSubaccountId: t.integer().notNull(),
    username: t.text().notNull(),
    host: t.text().notNull(),
    homeDirectory: t.text().notNull(),
    // Cleared when the sub-account is deleted.
    encryptedPassword: t.text(),
    // Bumped on rotation. The agent then makes a new key pair.
    credentialVersion: t.integer().notNull().default(1),
    status: t.text({ enum: BACKUP_ACCOUNT_STATUSES }).notNull(),
    // Set once the server is gone. Until then an operator can still recover its data.
    purgeAfter: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    rotatedAt: t.timestamp({ withTimezone: true }),
    deletedAt: t.timestamp({ withTimezone: true }),
  }),
  (table) => [
    uniqueIndex("backup_account_server_idx")
      .on(table.appServerId)
      .where(sql`${table.status} = 'active'`),
    index("backup_account_box_idx").on(table.boxId),
  ],
);
