import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgSchema,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const signSchema = pgSchema("sign");

// A file people sign. Its bytes never change: every signature covers its SHA-256.
export const document = signSchema.table(
  "document",
  {
    id: uuid()
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    workspaceId: text().notNull(),
    ownerId: text().notNull(),
    title: text().notNull(),
    fileName: text().notNull(),
    mime: text().notNull(),
    size: integer().notNull(),
    sha256: text().notNull(),
    blobKey: text().notNull(),
    // The Soroi app it came from, like "docs" or "pdf". Null for an upload here.
    source: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp({ withTimezone: true }),
    // When the signed files were last e-mailed to every party.
    sentAt: timestamp({ withTimezone: true }),
  },
  (table) => [index().on(table.workspaceId, table.ownerId)],
);

export const signer = signSchema.table(
  "signer",
  {
    id: uuid()
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    documentId: uuid()
      .notNull()
      .references(() => document.id, { onDelete: "cascade" }),
    name: text().notNull(),
    email: text().notNull(),
    // The secret of the signer's link. Anyone with it can see the document and sign as this row.
    token: text().notNull().unique(),
    invitedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    signedAt: timestamp({ withTimezone: true }),
    // "smart-id": a qualified signature in the .asice. "email": a simple signature with an e-mail code.
    method: text({ enum: ["smart-id", "email"] }),
    signedName: text(),
    // Smart-ID: the personal code from the certificate, like PNOEE-38001085718.
    identityCode: text(),
    signatureXml: text(),
    ip: text(),
    userAgent: text(),
    emailCodeHash: text(),
    emailCodeExpiresAt: timestamp({ withTimezone: true }),
    emailCodeTries: integer().notNull().default(0),
  },
  (table) => [index().on(table.documentId)],
);

// One Smart-ID try of a signer. It lives across the polls of the signing page.
export const smartIdAttempt = signSchema.table(
  "smart_id_attempt",
  {
    id: uuid()
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    signerId: uuid()
      .notNull()
      .references(() => signer.id, { onDelete: "cascade" }),
    stage: text({
      enum: ["certificate", "signing", "done", "failed"],
    }).notNull(),
    sessionId: text().notNull(),
    documentNumber: text(),
    certDer: text(),
    signatureId: text(),
    signingTime: timestamp({ withTimezone: true }),
    code: text(),
    error: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.signerId, table.createdAt)],
);

export type DocumentRow = typeof document.$inferSelect;
export type SignerRow = typeof signer.$inferSelect;
export type SmartIdAttemptRow = typeof smartIdAttempt.$inferSelect;
