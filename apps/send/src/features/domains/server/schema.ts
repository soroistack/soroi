import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sendSchema } from "~/platform/send-schema";

// drizzle-kit writes "create schema" only for a schema it finds in a schema file.
export { sendSchema };

export const RECORD_STATES = ["pending", "found", "failed"] as const;
export type RecordState = (typeof RECORD_STATES)[number];

export const domain = sendSchema.table(
  "domain",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    name: text().notNull(),
    // SES verifies a domain once per AWS account, so its answer does not say which workspace
    // owns the domain. This token in a TXT record does.
    proofToken: text().notNull(),
    proofFound: boolean().notNull().default(false),
    dkimTokens: text().array().notNull(),
    dkimZone: text().notNull(),
    dkimState: text({ enum: RECORD_STATES }).notNull().default("pending"),
    mailFromState: text({ enum: RECORD_STATES }).notNull().default("pending"),
    dmarcFound: boolean().notNull().default(false),
    spfFound: boolean().notNull().default(false),
    // Set while the workspace may send from the domain.
    confirmedAt: timestamp({ withTimezone: true }),
    checkedAt: timestamp({ withTimezone: true }),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique().on(table.workspaceId, table.name),
    // Several workspaces may try a domain. Only one can hold it confirmed.
    uniqueIndex("domain_confirmed_name")
      .on(table.name)
      .where(sql`${table.confirmedAt} is not null`),
    index().on(table.checkedAt),
  ],
);

export type DomainRow = typeof domain.$inferSelect;
