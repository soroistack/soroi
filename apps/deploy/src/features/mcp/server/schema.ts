import { sql } from "drizzle-orm";
import { index, pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { oauthApplication, user } from "~/features/accounts/server/auth-schema";
import { MCP_SCOPES } from "~/features/operations/operations";
import { Workspace } from "~/features/workspaces/server/schema";

// What a user allowed one OAuth client (an agent) to do. Its ID is the MCP actor's tokenId.
// OAuth tokens of the client and user map to the one active grant.
export const McpGrant = pgTable(
  "mcp_grant",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    userId: t
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    oauthClientId: t
      .text()
      .notNull()
      .references(() => oauthApplication.clientId, { onDelete: "cascade" }),
    scope: t.text({ enum: MCP_SCOPES }).notNull(),
    // Paid plans up to this monthly total run without a person's approval.
    spendCapCents: t.integer().notNull().default(0),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    revokedAt: t.timestamp({ withTimezone: true }),
    lastUsedAt: t.timestamp({ withTimezone: true }),
  }),
  (table) => [
    uniqueIndex("mcp_grant_active_idx")
      .on(table.userId, table.oauthClientId)
      .where(sql`${table.revokedAt} is null`),
    index("mcp_grant_workspace_idx").on(table.workspaceId),
  ],
);

export type McpGrantRow = typeof McpGrant.$inferSelect;
