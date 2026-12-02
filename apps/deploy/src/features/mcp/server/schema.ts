import { sql } from "drizzle-orm";
import { index, pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { MCP_SCOPES } from "~/features/operations/operations";
import { Workspace } from "~/features/workspaces/server/schema";

// Legacy tables of Deploy's own OAuth server for MCP. Agents now connect to Soroi MCP in Account,
// and Deploy has no OAuth server. The tables stay until the production switch's identity import
// (`accounts/server/identity-import.ts`) has run; the migration that drops the better-auth tables drops them.

// A client that registered itself (RFC 7591), e.g. Claude Code on first connect.
export const OauthClient = pgTable("oauth_client", (t) => ({
  clientId: t.text().primaryKey(),
  // sha256 of the secret for confidential clients. Null for public clients, which rely on PKCE.
  clientSecretHash: t.text(),
  name: t.text(),
  redirectUris: t.jsonb().$type<string[]>().notNull(),
  createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
}));

// One /oauth/authorize request. The consent page answers it by its id; then it holds the one-time code.
export const OauthAuthorization = pgTable(
  "oauth_authorization",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    clientId: t
      .text()
      .notNull()
      .references(() => OauthClient.clientId, { onDelete: "cascade" }),
    // The Soroi user who started it. Only they may answer the consent.
    userId: t.text().notNull(),
    redirectUri: t.text().notNull(),
    state: t.text(),
    codeChallenge: t.text().notNull(),
    scope: t.text().notNull().default(""),
    resource: t.text(),
    // sha256 of the authorization code, set when the person allows the agent.
    codeHash: t.text().unique(),
    expiresAt: t.timestamp({ withTimezone: true }).notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [index("oauth_authorization_user_idx").on(table.userId)],
);

// Access and refresh tokens, stored as sha256 hashes. A refresh rotates: the old row gets rotatedAt.
export const OauthToken = pgTable(
  "oauth_token",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    accessTokenHash: t.text().notNull().unique(),
    refreshTokenHash: t.text().unique(),
    clientId: t
      .text()
      .notNull()
      .references(() => OauthClient.clientId, { onDelete: "cascade" }),
    userId: t.text().notNull(),
    scope: t.text().notNull().default(""),
    // Null for tokens from before the move. They work for this app.
    resource: t.text(),
    accessExpiresAt: t.timestamp({ withTimezone: true }).notNull(),
    refreshExpiresAt: t.timestamp({ withTimezone: true }),
    // Set when the refresh token was used once. A second use revokes the client's tokens for the user.
    rotatedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    index("oauth_token_client_user_idx").on(table.clientId, table.userId),
  ],
);

// What a user allowed one OAuth client (an agent) to do. Its ID is the tokenId of plans made
// before Soroi MCP; `listAgentNames` still reads it for their labels.
// `oauthClientId` has no foreign key yet: production grants exist before the identity import
// copies their clients into oauth_client. The migration that drops the legacy tables adds it.
export const McpGrant = pgTable(
  "mcp_grant",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    userId: t.text().notNull(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    oauthClientId: t.text().notNull(),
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
