import { createHash } from "node:crypto";
import type { DbOrTx } from "~/platform/db";
import { deployOAuth } from "~/features/mcp/server/oauth";

// For database tests only: plays an MCP client and the person's browser against Deploy's OAuth server.

const REDIRECT = "http://localhost:33418/callback";
const VERIFIER = "v".repeat(43);
const BASE_URL = "http://localhost:3000";
const VIEWER_HEADER = "x-test-viewer";

// The lazy env import reads these.
export function stubOAuthEnv(stub: (name: string, value: string) => unknown) {
  stub("BASE_URL", BASE_URL);
  stub("AUTH_SECRET", "test-secret-test-secret-test-secret");
  stub("ENCRYPTION_KEYS", `v1:${Buffer.alloc(32, 7).toString("base64")}`);
}

export function oauthTestClient(db: DbOrTx) {
  const loaded = deployOAuth(db, {
    rateLimit: false,
    viewer: (request) => {
      const id = request.headers.get(VIEWER_HEADER);
      return Promise.resolve(id ? { id } : null);
    },
  });

  async function register(name = "Claude Code", redirectUri = REDIRECT) {
    const response = await (
      await loaded
    ).handlers.register(
      new Request(`${BASE_URL}/oauth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          client_name: name,
          redirect_uris: [redirectUri],
        }),
      }),
    );
    const client = (await response.json()) as { client_id: string };
    return client.client_id;
  }

  // Null when the authorize step does not lead to the consent page.
  async function startConsent(
    userId: string | null,
    clientId: string,
    redirectUri = REDIRECT,
  ) {
    const params = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: redirectUri,
      code_challenge: createHash("sha256").update(VERIFIER).digest("base64url"),
      code_challenge_method: "S256",
      state: "state-1",
    });
    const response = await (
      await loaded
    ).handlers.authorize(
      new Request(`${BASE_URL}/oauth/authorize?${params.toString()}`, {
        headers: userId ? { [VIEWER_HEADER]: userId } : {},
      }),
    );
    const location = new URL(response.headers.get("location") ?? "", BASE_URL);
    return location.searchParams.get("consent_code");
  }

  async function token(body: Record<string, string>) {
    const response = await (
      await loaded
    ).handlers.token(
      new Request(`${BASE_URL}/oauth/token`, {
        method: "POST",
        body: new URLSearchParams(body),
      }),
    );
    return (await response.json()) as {
      access_token?: string;
      refresh_token?: string;
      error?: string;
    };
  }

  // Swaps the code in the consent redirect for tokens, as the agent does.
  function redeem(clientId: string, redirectUri: string) {
    return token({
      grant_type: "authorization_code",
      client_id: clientId,
      code: new URL(redirectUri).searchParams.get("code") ?? "",
      redirect_uri: REDIRECT,
      code_verifier: VERIFIER,
    });
  }

  const refresh = (clientId: string, refreshToken: string) =>
    token({
      grant_type: "refresh_token",
      client_id: clientId,
      refresh_token: refreshToken,
    });

  async function verify(accessToken: string | undefined) {
    return (await loaded).verifyAccessToken(accessToken ?? "");
  }

  return { verify, register, startConsent, redeem, refresh };
}
