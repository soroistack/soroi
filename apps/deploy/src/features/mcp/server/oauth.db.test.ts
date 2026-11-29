import type { Db } from "~/platform/db";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import * as identityPeople from "~/features/accounts/server/identity-test-people";
import {
  checkAuthorizeRequest,
  createAuthorization,
  exchangeToken,
  findAccessToken,
  pkceChallengeOf,
  registerClient,
  revokeToken,
} from "~/features/mcp/server/oauth";
import { OauthToken } from "~/features/mcp/server/schema";
import {
  denyConsent,
  grantConsent,
  revokeGrant,
} from "~/features/mcp/server/service";
import { Workspace } from "~/features/workspaces/server/schema";
import { schema } from "~/platform/schema";

const databaseUrl = process.env.TEST_DATABASE_URL;
const REDIRECT = "http://localhost:33418/callback";
const VERIFIER = "a-verifier-that-is-long-enough-for-pkce-rules-0123";

describe.skipIf(!databaseUrl)("Deploy OAuth server (database)", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });
  const db: Db = drizzle({ client: pool, schema, casing: "snake_case" });
  const userIds: string[] = [];
  const workspaceIds: string[] = [];

  afterAll(async () => {
    if (workspaceIds.length > 0) {
      await db.delete(Workspace).where(inArray(Workspace.id, workspaceIds));
    }
    await identityPeople.deleteTestIdentity({ userIds, workspaceIds });
    await identityPeople.closeTestIdentity();
    await pool.end();
  });

  async function member() {
    const created = await identityPeople.createTestMember(db, {
      name: "OAuth tester",
    });
    userIds.push(created.user.id);
    workspaceIds.push(created.workspace.id);
    return created;
  }

  async function client(metadata: Record<string, unknown> = {}) {
    const registered = await registerClient(db, {
      client_name: "Test agent",
      redirect_uris: [REDIRECT],
      ...metadata,
    });
    if (!registered.ok) throw new Error(registered.description);
    return registered.client;
  }

  function authorizeParams(
    clientId: string,
    extra: Record<string, string> = {},
  ) {
    return new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: REDIRECT,
      code_challenge: pkceChallengeOf(VERIFIER),
      code_challenge_method: "S256",
      state: "xyz",
      ...extra,
    });
  }

  async function consented(
    clientId: string,
    owner: Awaited<ReturnType<typeof member>>,
  ) {
    const check = await checkAuthorizeRequest(db, authorizeParams(clientId));
    if (!check.ok) throw new Error("Authorize request refused.");
    const consentCode = await createAuthorization(
      db,
      check.request,
      owner.user.id,
    );
    const granted = await grantConsent(db, {
      consentCode,
      userId: owner.user.id,
      workspaceId: owner.workspace.id,
      scope: "read",
      spendCapCents: 0,
    });
    if (!granted.ok) throw new Error(granted.message);
    const redirect = new URL(granted.redirectUri);
    expect(redirect.searchParams.get("state")).toBe("xyz");
    return {
      code: redirect.searchParams.get("code") ?? "",
      grantId: granted.grantId,
    };
  }

  function token(body: Record<string, string>, headers = new Headers()) {
    return exchangeToken(db, { headers, body: new URLSearchParams(body) });
  }

  function redeem(clientId: string, code: string, verifier = VERIFIER) {
    return token({
      grant_type: "authorization_code",
      client_id: clientId,
      code,
      redirect_uri: REDIRECT,
      code_verifier: verifier,
    });
  }

  it("refuses bad registrations", async () => {
    expect(
      await registerClient(db, { redirect_uris: ["http://evil.example/cb"] }),
    ).toMatchObject({ ok: false, error: "invalid_redirect_uri" });
    expect(await registerClient(db, { redirect_uris: [] })).toMatchObject({
      ok: false,
      error: "invalid_client_metadata",
    });
    expect(
      await registerClient(db, {
        redirect_uris: [REDIRECT],
        grant_types: ["client_credentials"],
      }),
    ).toMatchObject({ ok: false, error: "invalid_client_metadata" });
  });

  it("never redirects to an unregistered address and requires PKCE S256", async () => {
    const agent = await client();
    expect(
      await checkAuthorizeRequest(db, authorizeParams("unknown-client")),
    ).toMatchObject({ ok: false, kind: "page" });
    expect(
      await checkAuthorizeRequest(
        db,
        authorizeParams(agent.client_id, {
          redirect_uri: "https://evil.example/cb",
        }),
      ),
    ).toMatchObject({ ok: false, kind: "page" });
    const plain = await checkAuthorizeRequest(
      db,
      authorizeParams(agent.client_id, { code_challenge_method: "plain" }),
    );
    expect(plain).toMatchObject({ ok: false, kind: "redirect" });
    if (plain.ok || plain.kind !== "redirect")
      throw new Error("Expected a redirect.");
    const location = new URL(plain.location);
    expect(location.origin + location.pathname).toBe(REDIRECT);
    expect(location.searchParams.get("error")).toBe("invalid_request");
    expect(location.searchParams.get("state")).toBe("xyz");
  });

  it("issues tokens for a code once, and only with the right verifier", async () => {
    const owner = await member();
    const agent = await client();
    const wrong = await consented(agent.client_id, owner);
    expect(
      await redeem(agent.client_id, wrong.code, "b".repeat(43)),
    ).toMatchObject({
      ok: false,
      error: "invalid_grant",
    });
    // A failed attempt still uses the code up.
    expect(await redeem(agent.client_id, wrong.code)).toMatchObject({
      ok: false,
    });

    const { code } = await consented(agent.client_id, owner);
    const other = await client();
    expect(await redeem(other.client_id, code)).toMatchObject({ ok: false });

    const fresh = await consented(agent.client_id, owner);
    const issued = await redeem(agent.client_id, fresh.code);
    if (!issued.ok) throw new Error(issued.description);
    expect(issued.tokens).toMatchObject({
      token_type: "Bearer",
      expires_in: 3600,
    });
    expect(await findAccessToken(db, issued.tokens.access_token)).toMatchObject(
      {
        clientId: agent.client_id,
        userId: owner.user.id,
      },
    );
    expect(await redeem(agent.client_id, fresh.code)).toMatchObject({
      ok: false,
      error: "invalid_grant",
    });
    // Only hashes are stored.
    const rows = await db
      .select()
      .from(OauthToken)
      .where(eq(OauthToken.clientId, agent.client_id));
    expect(JSON.stringify(rows)).not.toContain(issued.tokens.access_token);
  });

  it("rotates refresh tokens and ends the connection's tokens on reuse", async () => {
    const owner = await member();
    const agent = await client();
    const { code } = await consented(agent.client_id, owner);
    const first = await redeem(agent.client_id, code);
    if (!first.ok) throw new Error(first.description);

    const refresh = (refreshToken: string) =>
      token({
        grant_type: "refresh_token",
        client_id: agent.client_id,
        refresh_token: refreshToken,
      });
    const second = await refresh(first.tokens.refresh_token);
    if (!second.ok) throw new Error(second.description);
    expect(second.tokens.refresh_token).not.toBe(first.tokens.refresh_token);
    expect(
      await findAccessToken(db, second.tokens.access_token),
    ).not.toBeNull();

    expect(await refresh(first.tokens.refresh_token)).toMatchObject({
      ok: false,
      error: "invalid_grant",
    });
    expect(await findAccessToken(db, second.tokens.access_token)).toBeNull();
    expect(await refresh(second.tokens.refresh_token)).toMatchObject({
      ok: false,
    });
  });

  it("stops refreshing after the person removes the connection", async () => {
    const owner = await member();
    const agent = await client();
    const { code, grantId } = await consented(agent.client_id, owner);
    const issued = await redeem(agent.client_id, code);
    if (!issued.ok) throw new Error(issued.description);
    await revokeGrant(db, { grantId, userId: owner.user.id });
    expect(
      await token({
        grant_type: "refresh_token",
        client_id: agent.client_id,
        refresh_token: issued.tokens.refresh_token,
      }),
    ).toMatchObject({ ok: false });
    expect(await findAccessToken(db, issued.tokens.access_token)).toBeNull();
  });

  it("checks the secret of confidential clients and revokes tokens", async () => {
    const owner = await member();
    const agent = await client({
      token_endpoint_auth_method: "client_secret_basic",
    });
    expect(agent.client_secret).toBeTruthy();
    const { code } = await consented(agent.client_id, owner);
    expect(await redeem(agent.client_id, code)).toMatchObject({
      ok: false,
      error: "invalid_client",
      status: 401,
    });

    const again = await consented(agent.client_id, owner);
    const basic = Buffer.from(
      `${agent.client_id}:${agent.client_secret}`,
    ).toString("base64");
    const issued = await token(
      {
        grant_type: "authorization_code",
        code: again.code,
        redirect_uri: REDIRECT,
        code_verifier: VERIFIER,
      },
      new Headers({ authorization: `Basic ${basic}` }),
    );
    if (!issued.ok) throw new Error(issued.description);
    expect(
      await revokeToken(db, {
        headers: new Headers({ authorization: `Basic ${basic}` }),
        body: new URLSearchParams({ token: issued.tokens.refresh_token }),
      }),
    ).toEqual({ ok: true });
    expect(await findAccessToken(db, issued.tokens.access_token)).toBeNull();
  });

  it("sends access_denied back when the person refuses", async () => {
    const owner = await member();
    const stranger = await member();
    const agent = await client();
    const check = await checkAuthorizeRequest(
      db,
      authorizeParams(agent.client_id),
    );
    if (!check.ok) throw new Error("Authorize request refused.");
    const consentCode = await createAuthorization(
      db,
      check.request,
      owner.user.id,
    );
    expect(
      await denyConsent(db, { consentCode, userId: stranger.user.id }),
    ).toMatchObject({ ok: false, reason: "not_found" });
    const denied = await denyConsent(db, {
      consentCode,
      userId: owner.user.id,
    });
    if (!denied.ok) throw new Error(denied.message);
    expect(new URL(denied.redirectUri).searchParams.get("error")).toBe(
      "access_denied",
    );
  });
});
