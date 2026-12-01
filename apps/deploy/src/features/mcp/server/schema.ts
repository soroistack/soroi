import { sql } from "drizzle-orm";
import { index, pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { MCP_SCOPES } from "~/features/operations/operations";
import { Workspace } from "~/features/workspaces/server/schema";

// The tables of the OAuth server in @soroi/auth (oauth.ts). The package reads and writes them by name,
// so a change here must match its `oauthServerTables`.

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

// What a user allowed one OAuth client (an agent) to do. Its ID is the MCP actor's tokenId.
// OAuth tokens of the client and user map to the one active grant.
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
