import { randomUUID } from "node:crypto";
import type { Db } from "~/platform/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { identityDb } from "~/features/accounts/server/identity-db";
import { importSoroiIdentity } from "~/features/accounts/server/identity-import";
import {
  IdentityMember,
  IdentityUser,
  IdentityWorkspace,
} from "~/features/accounts/server/identity-tables";
import * as identityPeople from "~/features/accounts/server/identity-test-people";
import {
  oauthAccessToken,
  oauthApplication,
  user as legacyUser,
} from "~/features/accounts/server/legacy-auth-schema";
import { AuditEvent } from "~/features/audit/server/schema";
import {
  McpGrant,
  OauthClient,
  OauthToken,
} from "~/features/mcp/server/schema";
import { OperationPlan } from "~/features/operations/server/schema";
import { Workspace } from "~/features/workspaces/server/schema";
import { hashToken } from "~/platform/encryption";
import { schema } from "~/platform/schema";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("Soroi identity import (database)", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });
  const db: Db = drizzle({ client: pool, schema, casing: "snake_case" });

  afterAll(async () => {
    await identityPeople.closeTestIdentity();
    await pool.end();
  });

  type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
  type IdentityTx = Parameters<
    Parameters<Awaited<ReturnType<typeof identityDb>>["transaction"]>[0]
  >[0];
  const ROLLBACK = new Error("rollback");

  // The import touches every row, so each test runs in two transactions and rolls both back.
  async function inRollback(run: (tx: Tx, itx: IdentityTx) => Promise<void>) {
    await identityPeople.findTestPersonByEmail("prepare@example.test");
    const identity = await identityDb();
    await expect(
      identity.transaction(async (itx) => {
        await db.transaction(async (tx) => {
          await run(tx, itx);
          throw ROLLBACK;
        });
      }),
    ).rejects.toBe(ROLLBACK);
  }

  // A Dokkr production database before the switch: better-auth users, rows with their ids, agent tokens.
  // Earlier Deploy rows and people in the shared test database take part too; tests check only their own.
  async function seed(tx: Tx, itx: IdentityTx) {
    const tag = randomUUID().slice(0, 8);
    const ownerEmail = `owner-${tag}@example.test`;
    const otherEmail = `other-${tag}@example.test`;
    const ownerOld = `legacy-${tag}-owner`;
    const otherOld = `legacy-${tag}-other`;
    await tx.insert(legacyUser).values([
      { id: ownerOld, name: "Owner", email: ownerEmail, emailVerified: true },
      { id: otherOld, name: "Other", email: otherEmail, emailVerified: true },
    ]);
    // The other person already has a Soroi account.
    const existing = { id: randomUUID() };
    await itx.insert(IdentityUser).values({
      id: existing.id,
      email: otherEmail,
      name: "Other",
      emailVerifiedAt: new Date(),
      createdAt: new Date(),
    });

    const [workspace] = await tx
      .insert(Workspace)
      .values({ name: `Dokkr ${tag}` })
      .returning();
    if (!workspace) throw new Error("No workspace.");

    const clientId = `client-${tag}`;
    await tx.insert(oauthApplication).values({
      id: randomUUID(),
      name: "Claude Code",
      clientId,
      redirectUrls: "http://localhost:33418/callback",
      type: "public",
      userId: ownerOld,
    });
    const badClientId = `bad-${tag}`;
    await tx.insert(oauthApplication).values({
      id: randomUUID(),
      name: "Claude Code",
      clientId: badClientId,
      redirectUrls: "https://ok.test/,javascript:alert(1)//",
      type: "public",
    });
    const accessHash = hashToken(`access-${tag}`);
    await tx.insert(oauthAccessToken).values({
      id: randomUUID(),
      accessToken: accessHash,
      refreshToken: hashToken(`refresh-${tag}`),
      accessTokenExpiresAt: new Date(Date.now() + 3_600_000),
      refreshTokenExpiresAt: new Date(Date.now() + 86_400_000),
      clientId,
      userId: ownerOld,
      scopes: "openid offline_access",
    });
    const [grant] = await tx
      .insert(McpGrant)
      .values({
        userId: ownerOld,
        workspaceId: workspace.id,
        oauthClientId: clientId,
        scope: "write",
      })
      .returning({ id: McpGrant.id });
    const [plan] = await tx
      .insert(OperationPlan)
      .values({
        workspaceId: workspace.id,
        operation: "test.rename_workspace",
        input: {},
        inputHash: "x",
        plan: {} as never,
        actor: { type: "user", userId: ownerOld },
        approvedBy: ownerOld,
      })
      .returning({ id: OperationPlan.id });
    await tx.insert(AuditEvent).values({
      workspaceId: workspace.id,
      actorType: "user",
      actorId: otherOld,
      type: "agent.connected",
      subjectType: "agent",
      subjectLabel: "Claude Code",
    });
    if (!grant || !plan) throw new Error("No seed rows.");
    return {
      ownerEmail,
      ownerOld,
      otherOld,
      existing,
      workspace,
      clientId,
      badClientId,
      accessHash,
      grantId: grant.id,
      planId: plan.id,
    };
  }

  it("changes nothing on a dry run", async () => {
    await inRollback(async (tx, itx) => {
      const seeded = await seed(tx, itx);
      const result = await importSoroiIdentity(tx, itx, {
        ownerEmail: seeded.ownerEmail,
        apply: false,
      });
      if (!result.ok) throw new Error(result.message);
      expect(result.report.applied).toBe(false);
      expect(
        result.report.rowsRemapped["mcp_grant.user_id"],
      ).toBeGreaterThanOrEqual(1);

      const [grant] = await tx
        .select({ userId: McpGrant.userId })
        .from(McpGrant)
        .where(eq(McpGrant.id, seeded.grantId));
      expect(grant?.userId).toBe(seeded.ownerOld);
      expect(
        await itx
          .select()
          .from(IdentityWorkspace)
          .where(eq(IdentityWorkspace.id, seeded.workspace.id)),
      ).toEqual([]);
      expect(
        await tx
          .select()
          .from(OauthClient)
          .where(eq(OauthClient.clientId, seeded.clientId)),
      ).toEqual([]);
    });
  });

  it("refuses to match an unverified Soroi account", async () => {
    await inRollback(async (tx, itx) => {
      const seeded = await seed(tx, itx);
      await itx
        .update(IdentityUser)
        .set({ emailVerifiedAt: null })
        .where(eq(IdentityUser.id, seeded.existing.id));
      expect(
        await importSoroiIdentity(tx, itx, {
          ownerEmail: seeded.ownerEmail,
          apply: true,
        }),
      ).toMatchObject({ ok: false, reason: "unverified_account" });
    });
  });

  it("asks for the owner when several people exist", async () => {
    await inRollback(async (tx, itx) => {
      await seed(tx, itx);
      const result = await importSoroiIdentity(tx, itx, { apply: false });
      expect(result).toMatchObject({ ok: false, reason: "owner_unknown" });
    });
  });

  it("moves people, workspaces, user columns and agent tokens", async () => {
    await inRollback(async (tx, itx) => {
      const seeded = await seed(tx, itx);
      const result = await importSoroiIdentity(tx, itx, {
        ownerEmail: seeded.ownerEmail,
        apply: true,
      });
      if (!result.ok) throw new Error(result.message);
      const ownerNew = result.report.people.find(
        (person) => person.from === seeded.ownerOld,
      );
      const otherNew = result.report.people.find(
        (person) => person.from === seeded.otherOld,
      );
      expect(ownerNew?.created).toBe(true);
      expect(otherNew).toMatchObject({
        created: false,
        to: seeded.existing.id,
      });

      const [soroiWorkspace] = await itx
        .select()
        .from(IdentityWorkspace)
        .where(eq(IdentityWorkspace.id, seeded.workspace.id));
      expect(soroiWorkspace?.name).toBe(seeded.workspace.name);
      const members = await itx
        .select()
        .from(IdentityMember)
        .where(eq(IdentityMember.workspaceId, seeded.workspace.id));
      expect(members).toMatchObject([{ userId: ownerNew?.to, role: "owner" }]);

      const [grant] = await tx
        .select({ userId: McpGrant.userId })
        .from(McpGrant)
        .where(eq(McpGrant.id, seeded.grantId));
      expect(grant?.userId).toBe(ownerNew?.to);
      const [plan] = await tx
        .select({
          actor: OperationPlan.actor,
          approvedBy: OperationPlan.approvedBy,
        })
        .from(OperationPlan)
        .where(eq(OperationPlan.id, seeded.planId));
      expect(plan).toEqual({
        actor: { type: "user", userId: ownerNew?.to },
        approvedBy: ownerNew?.to,
      });
      const audit = await tx
        .select({ actorId: AuditEvent.actorId })
        .from(AuditEvent)
        .where(eq(AuditEvent.workspaceId, seeded.workspace.id));
      expect(audit).toEqual([{ actorId: seeded.existing.id }]);

      const [client] = await tx
        .select()
        .from(OauthClient)
        .where(eq(OauthClient.clientId, seeded.clientId));
      expect(client).toMatchObject({
        name: "Claude Code",
        redirectUris: ["http://localhost:33418/callback"],
        clientSecretHash: null,
      });
      const [token] = await tx
        .select()
        .from(OauthToken)
        .where(eq(OauthToken.accessTokenHash, seeded.accessHash));
      expect(token?.userId).toBe(ownerNew?.to);

      expect(
        result.report.refusedClients.filter(
          (row) => row.clientId === seeded.badClientId,
        ),
      ).toEqual([
        {
          clientId: seeded.badClientId,
          name: "Claude Code",
          problem: "uses a blocked scheme",
        },
      ]);
      expect(
        await tx
          .select()
          .from(OauthClient)
          .where(eq(OauthClient.clientId, seeded.badClientId)),
      ).toEqual([]);

      // Running it again finds everything in place.
      const again = await importSoroiIdentity(tx, itx, {
        ownerEmail: seeded.ownerEmail,
        apply: true,
      });
      if (!again.ok) throw new Error(again.message);
      expect(
        again.report.workspaces.find((row) => row.id === seeded.workspace.id),
      ).toMatchObject({ created: false });
      expect(again.report.oauthClients).toBe(0);
    });
  });
});
