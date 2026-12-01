import type { OAuthServerConfig } from "@soroi/auth";
import type { DbOrTx } from "~/platform/db";
import { createOAuthServer } from "@soroi/auth";
import { appUrl } from "@soroi/suite/urls";
import { MCP_PATH } from "~/features/mcp/mcp";
import { MCP_CORS_HEADERS } from "~/features/mcp/server/mcp-cors";
import { authDb } from "~/platform/auth-db";

// Deploy's OAuth server for MCP clients comes from @soroi/auth. Its tables stay in Deploy's own
// database: Deploy must start without the identity database, and a grant and its code are one transaction.
// The person signs in through Soroi Account; Deploy's consent page picks workspace, scope and cap.
// The settings load lazily, because the operations registry imports this module in scripts.
export async function deployOAuth(
  db: DbOrTx,
  overrides: Partial<OAuthServerConfig> = {},
) {
  const { env } = await import("~/platform/env");
  return createOAuthServer({
    url: env.BASE_URL,
    resource: `${env.BASE_URL}${MCP_PATH}`,
    name: "Soroi Deploy",
    db: authDb(db),
    schema: "public",
    consentPage: "/oauth/consent",
    viewer: async (request) => {
      const { viewerFromHeaders } =
        await import("~/features/accounts/server/auth");
      return (await viewerFromHeaders(request.headers))?.user ?? null;
    },
    signIn: (back) =>
      appUrl(
        "account",
        env.SOROI_DOMAIN,
        `/login?next=${encodeURIComponent(back)}`,
      ),
    isConnected: async (tx, { userId, clientId }) => {
      const rows = await tx.query(
        `select 1 from mcp_grant where user_id = $1 and oauth_client_id = $2 and revoked_at is null`,
        [userId, clientId],
      );
      return rows.length > 0;
    },
    headers: MCP_CORS_HEADERS,
    ...overrides,
  });
}
