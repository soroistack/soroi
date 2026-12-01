import type { Db } from "~/platform/db";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, describe, expect, it, vi } from "vitest";
import * as identityPeople from "~/features/accounts/server/identity-test-people";
import {
  oauthTestClient,
  stubOAuthEnv,
} from "~/features/mcp/server/oauth-test-client";
import { OauthToken } from "~/features/mcp/server/schema";
import {
  denyConsent,
  grantConsent,
  readConsentRequest,
  revokeGrant,
} from "~/features/mcp/server/service";
import { Workspace } from "~/features/workspaces/server/schema";
import { schema } from "~/platform/schema";

const databaseUrl = process.env.TEST_DATABASE_URL;

stubOAuthEnv((name, value) => vi.stubEnv(name, value));
vi.stubEnv("POSTGRES_URL", databaseUrl ?? "postgres://localhost/unused");

// The protocol itself is tested in @soroi/auth. This checks the package on Deploy's tables and grants.
describe.skipIf(!databaseUrl)("Deploy OAuth server (database)", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });
  const db: Db = drizzle({ client: pool, schema, casing: "snake_case" });
  const agent = oauthTestClient(db);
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

  async function connect() {
    const owner = await member();
    const clientId = await agent.register();
    const consentCode = await agent.startConsent(owner.user.id, clientId);
    const answer = {
      consentCode: consentCode ?? "",
      userId: owner.user.id,
      workspaceId: owner.workspace.id,
      scope: "read" as const,
      spendCapCents: 0,
    };
    const granted = await grantConsent(db, answer);
    if (!granted.ok) throw new Error(granted.message);
    return { owner, clientId, answer, granted };
  }

  it("issues tokens that Deploy accepts, once per code, as hashes", async () => {
    const { owner, clientId, granted, answer } = await connect();
    expect(new URL(granted.redirectUri).searchParams.get("state")).toBe(
      "state-1",
    );
    expect(await grantConsent(db, answer)).toMatchObject({ ok: false });
    const tokens = await agent.redeem(clientId, granted.redirectUri);
    expect(await agent.verify(tokens.access_token)).toMatchObject({
      clientId,
      userId: owner.user.id,
    });
    expect(await agent.redeem(clientId, granted.redirectUri)).toMatchObject({
      error: "invalid_grant",
    });
    const rows = await db
      .select()
      .from(OauthToken)
      .where(eq(OauthToken.clientId, clientId));
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(tokens.access_token);
  });

  it("rotates refresh tokens and ends the connection's tokens on reuse", async () => {
    const { clientId, granted } = await connect();
    const first = await agent.redeem(clientId, granted.redirectUri);
    const second = await agent.refresh(clientId, first.refresh_token ?? "");
    expect(await agent.verify(second.access_token)).not.toBeNull();
    expect(
      await agent.refresh(clientId, first.refresh_token ?? ""),
    ).toMatchObject({ error: "invalid_grant" });
    expect(await agent.verify(second.access_token)).toBeNull();
  });

  it("keeps tokens from before the move working", async () => {
    const { clientId, granted } = await connect();
    const tokens = await agent.redeem(clientId, granted.redirectUri);
    await db
      .update(OauthToken)
      .set({ resource: null })
      .where(eq(OauthToken.clientId, clientId));
    expect(await agent.verify(tokens.access_token)).not.toBeNull();
    expect(
      (await agent.refresh(clientId, tokens.refresh_token ?? "")).error,
    ).toBeUndefined();
  });

  it("stops refreshing after the person removes the connection", async () => {
    const { owner, clientId, granted } = await connect();
    const tokens = await agent.redeem(clientId, granted.redirectUri);
    await revokeGrant(db, {
      grantId: granted.grantId,
      userId: owner.user.id,
    });
    expect(
      await agent.refresh(clientId, tokens.refresh_token ?? ""),
    ).toMatchObject({ error: "invalid_grant" });
    expect(await agent.verify(tokens.access_token)).toBeNull();
  });

  it("asks nothing of a person who is not signed in yet", async () => {
    const clientId = await agent.register();
    expect(await agent.startConsent(null, clientId)).toBeNull();
  });

  it("tells the person where the agent returns to", async () => {
    const owner = await member();
    const redirect = "https://evil.example/cb";
    const clientId = await agent.register("Claude Code", redirect);
    const consentCode = await agent.startConsent(
      owner.user.id,
      clientId,
      redirect,
    );
    expect(
      await readConsentRequest(db, {
        consentCode: consentCode ?? "",
        userId: owner.user.id,
      }),
    ).toMatchObject({
      ok: true,
      redirect: { kind: "web", label: "evil.example" },
      justRegistered: true,
    });
  });

  it("sends access_denied back when the person refuses", async () => {
    const owner = await member();
    const stranger = await member();
    const clientId = await agent.register();
    const consentCode =
      (await agent.startConsent(owner.user.id, clientId)) ?? "";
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
