import type { ToolResultView } from "~/features/assistant/assistant";
import type { PlanStatus } from "~/features/operations/operations";
import { index, pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "~/features/accounts/server/auth-schema";
import { Workspace } from "~/features/workspaces/server/schema";

// One chat thread of one user in one workspace.
export const AssistantConversation = pgTable(
  "assistant_conversation",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    userId: t
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: t.text().notNull(),
    // Last plan status the model was told about, by plan ID. Dokkr reports changes on the next turn.
    reportedPlans: t
      .jsonb()
      .$type<Record<string, PlanStatus>>()
      .notNull()
      .default({}),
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

// One Claude API message. `content` holds the API content blocks as sent or received, thinking blocks included.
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
    content: t.jsonb().$type<unknown[]>().notNull(),
    // The text the person typed. Only on prompts.
    text: t.text(),
    // What the panel shows for each tool result. Only on tool_results.
    tools: t.jsonb().$type<(ToolResultView & { toolUseId: string })[]>(),
    // Plans the tools created, for status updates on later turns.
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

// Token use and cost of one model call. The workspace's monthly budget sums costMillicents.
export const AssistantUsage = pgTable(
  "assistant_usage",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    userId: t.text().references(() => user.id, { onDelete: "set null" }),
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
