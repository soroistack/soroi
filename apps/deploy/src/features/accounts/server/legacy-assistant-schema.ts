// The tables of the removed in-app assistant. Deploy no longer reads or writes them: AI work comes
// from the person's own agent over Soroi MCP. They stay so drizzle-kit does not drop them, and so the
// identity import can remap their user ids. A later migration drops them and removes this file.
import { index, pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { Workspace } from "~/features/workspaces/server/schema";

export const AssistantConversation = pgTable(
  "assistant_conversation",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    userId: t.text().notNull(),
    title: t.text().notNull(),
    reportedPlans: t.jsonb().notNull().default({}),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    index("assistant_conversation_owner_idx").on(
      table.userId,
      table.workspaceId,
      table.updatedAt,
    ),
  ],
);

export const AssistantMessage = pgTable(
  "assistant_message",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    conversationId: t
      .uuid()
      .notNull()
      .references(() => AssistantConversation.id, { onDelete: "cascade" }),
    seq: t.integer().notNull(),
    role: t.text({ enum: ["user", "assistant"] }).notNull(),
    kind: t.text({ enum: ["prompt", "reply", "tool_results"] }).notNull(),
    content: t.jsonb().notNull(),
    text: t.text(),
    tools: t.jsonb(),
    planIds: t.uuid().array().notNull().default([]),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    uniqueIndex("assistant_message_seq_idx").on(
      table.conversationId,
      table.seq,
    ),
  ],
);

export const AssistantUsage = pgTable(
  "assistant_usage",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    userId: t.text(),
    conversationId: t
      .uuid()
      .references(() => AssistantConversation.id, { onDelete: "set null" }),
    model: t.text().notNull(),
    inputTokens: t.integer().notNull(),
    outputTokens: t.integer().notNull(),
    cacheReadTokens: t.integer().notNull(),
    cacheWriteTokens: t.integer().notNull(),
    costMillicents: t.integer().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    index("assistant_usage_workspace_idx").on(
      table.workspaceId,
      table.createdAt,
    ),
  ],
);
