import {
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { WEBHOOK_EVENTS } from "~/features/webhooks/webhook-events";
import { sendSchema } from "~/platform/send-schema";

export const webhook = sendSchema.table(
  "webhook",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    url: text().notNull(),
    // Signs every event, so it is stored as is. Only admins see it.
    secret: text().notNull(),
    events: text({ enum: WEBHOOK_EVENTS }).array().notNull(),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.workspaceId)],
);

export const DELIVERY_STATES = ["pending", "delivered", "failed"] as const;

export const webhookDelivery = sendSchema.table(
  "webhook_delivery",
  {
    id: uuid().primaryKey().defaultRandom(),
    webhookId: uuid()
      .notNull()
      .references(() => webhook.id, { onDelete: "cascade" }),
    eventType: text().notNull(),
    payload: jsonb().notNull(),
    state: text({ enum: DELIVERY_STATES }).notNull().default("pending"),
    attempts: integer().notNull().default(0),
    nextAttemptAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lastError: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.state, table.nextAttemptAt),
    index().on(table.webhookId, table.createdAt),
  ],
);

export type WebhookRow = typeof webhook.$inferSelect;
