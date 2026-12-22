import {
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { channel } from "~/features/channels/server/schema";
import { chatSchema } from "~/platform/chat-schema";

export const WEBHOOK_KINDS = ["incoming", "outgoing"] as const;
export type WebhookKind = (typeof WEBHOOK_KINDS)[number];

export const webhook = chatSchema.table(
  "webhook",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    channelId: uuid()
      .notNull()
      .references(() => channel.id, { onDelete: "cascade" }),
    kind: text({ enum: WEBHOOK_KINDS }).notNull(),
    // Incoming: the bot name when a post has no username. Outgoing: a label.
    name: text().notNull(),
    // Incoming: the secret part of the post URL. Outgoing: the signing key (whsec_...).
    secret: text().notNull().unique(),
    // Outgoing only: where the events go.
    url: text(),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp({ withTimezone: true }),
    // Outgoing only: the result of the newest delivery attempt, shown in channel settings.
    lastStatus: text(),
  },
  (table) => [index().on(table.channelId)],
);

export const DELIVERY_STATES = ["pending", "delivered", "failed"] as const;

// Outgoing events wait here until the receiver answers 2xx or the retries run out.
export const webhookDelivery = chatSchema.table(
  "webhook_delivery",
  {
    id: uuid().primaryKey().defaultRandom(),
    webhookId: uuid()
      .notNull()
      .references(() => webhook.id, { onDelete: "cascade" }),
    payload: jsonb().notNull(),
    state: text({ enum: DELIVERY_STATES }).notNull().default("pending"),
    attempts: integer().notNull().default(0),
    nextAttemptAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lastError: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.state, table.nextAttemptAt)],
);
