import {
  bigint,
  boolean,
  index,
  integer,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { project } from "~/features/projects/server/schema";
import { secretsSchema } from "~/platform/pg-schema";

// Every value here is ciphertext or a public key. See packages/secrets-crypto/SPEC.md.
export const e2eAccount = secretsSchema.table("e2e_account", {
  userId: uuid().primaryKey(),
  salt: text().notNull(),
  encPublic: text().notNull(),
  sigPublic: text().notNull(),
  keyBundleSig: text().notNull(),
  keyset: text().notNull(),
  recoveryKeyset: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const vaultKey = secretsSchema.table(
  "vault_key",
  {
    projectId: uuid()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    keyVersion: integer().notNull(),
    inboxPublic: text().notNull(),
    inboxPrivate: text().notNull(),
    // The key of keyVersion - 1, sealed with this one. Null for version 1.
    previousKey: text(),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.keyVersion] })],
);

export const vaultKeyGrant = secretsSchema.table(
  "vault_key_grant",
  {
    projectId: uuid()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    keyVersion: integer().notNull(),
    userId: uuid().notNull(),
    sealed: text().notNull(),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.keyVersion, t.userId] }),
    index().on(t.userId),
  ],
);

// Orders every item write, so a client pulls only what changed after its cursor.
export const itemSeq = secretsSchema.sequence("item_seq");

export const item = secretsSchema.table(
  "item",
  {
    id: uuid().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    version: integer().notNull(),
    keyVersion: integer().notNull(),
    blob: text().notNull(),
    // "user", or "agent:<session>" for MCP writes.
    source: text().notNull(),
    seq: bigint({ mode: "number" }).notNull(),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedBy: uuid().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
    // Last change of a secret value. The rotation list compares it with revoke times.
    valueChangedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.projectId, t.seq)],
);

// Append-only. Restoring an old version writes it again as a new version.
export const itemVersion = secretsSchema.table(
  "item_version",
  {
    itemId: uuid()
      .notNull()
      .references(() => item.id, { onDelete: "cascade" }),
    version: integer().notNull(),
    keyVersion: integer().notNull(),
    blob: text().notNull(),
    source: text().notNull(),
    deleted: boolean().notNull(),
    valueChanged: boolean().notNull(),
    updatedBy: uuid().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.version] })],
);
