import type { MethodKind } from "~/features/payments/pay-details";
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { group, splitSchema } from "~/features/groups/server/schema";

// A way a Soroi account gets paid back. Only people who share a group with the owner see it.
// value is the IBAN without spaces, or the Revolut, PayPal.me or Wise name. holder is set for an IBAN.
export const paymentMethod = splitSchema.table(
  "payment_method",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid().notNull(),
    kind: text().$type<MethodKind>().notNull(),
    value: text().notNull(),
    holder: text().notNull().default(""),
    isDefault: boolean().notNull().default(false),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.userId),
    uniqueIndex("payment_method_one_default")
      .on(table.userId)
      .where(sql`${table.isDefault}`),
  ],
);

// The one method a person shows in one group. Without a row the group sees all of them, the default first.
export const groupMethod = splitSchema.table(
  "group_method",
  {
    groupId: uuid()
      .notNull()
      .references(() => group.id, { onDelete: "cascade" }),
    userId: uuid().notNull(),
    methodId: uuid()
      .notNull()
      .references(() => paymentMethod.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.groupId, table.userId] })],
);

// Every change to a person's payment methods. A changed IBAN can redirect money, so the owner sees each change.
export const paymentLog = splitSchema.table(
  "payment_log",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid().notNull(),
    text: text().notNull(),
    via: text(),
    createdAt: timestamp({ withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
  },
  (table) => [index().on(table.userId, table.createdAt)],
);

// Someone who owes a person asked them to add payment details. One row per pair and group; asking again updates it.
export const detailsRequest = splitSchema.table(
  "details_request",
  {
    groupId: uuid()
      .notNull()
      .references(() => group.id, { onDelete: "cascade" }),
    fromUserId: uuid().notNull(),
    toUserId: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.groupId, table.fromUserId, table.toUserId] }),
    index().on(table.toUserId),
  ],
);
