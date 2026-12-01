import type { Db } from "~/platform/db";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { identityDb } from "~/features/accounts/server/identity-db";
import { IdentityUser } from "~/features/accounts/server/identity-tables";
import * as identityPeople from "~/features/accounts/server/identity-test-people";
import { SUPERADMIN_EMAIL } from "~/features/accounts/server/superadmin";
import { assertDomainFree } from "~/features/apps/server/domains";
import { Workspace } from "~/features/workspaces/server/schema";
import { schema } from "~/platform/schema";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("reserved app domains (database)", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 2 });
  const db: Db = drizzle({ client: pool, schema, casing: "snake_case" });
  const userIds: string[] = [];
  const workspaceIds: string[] = [];

  afterAll(async () => {
    if (workspaceIds.length > 0)
      await db.delete(Workspace).where(inArray(Workspace.id, workspaceIds));
    await identityPeople.deleteTestIdentity({ userIds, workspaceIds });
    await identityPeople.closeTestIdentity();
    await pool.end();
  });

  async function member() {
    const created = await identityPeople.createTestMember(db, { name: "Dana" });
    userIds.push(created.user.id);
    workspaceIds.push(created.workspace.id);
    return created;
  }

  it("lets only the platform owner's workspace use them", async () => {
    const stranger = await member();
    for (const domain of ["soroi.dev", "x.soroi.dev", "shop.kaarel.dev"]) {
      await expect(
        assertDomainFree(db, domain, stranger.workspace.id),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    await expect(
      assertDomainFree(db, "shop.example.com", stranger.workspace.id),
    ).resolves.toBeUndefined();

    const owner = await member();
    const identity = await identityDb();
    await identity
      .update(IdentityUser)
      .set({ email: SUPERADMIN_EMAIL })
      .where(eq(IdentityUser.id, owner.user.id));
    await expect(
      assertDomainFree(db, "x.soroi.dev", owner.workspace.id),
    ).resolves.toBeUndefined();

    await identity
      .update(IdentityUser)
      .set({ emailVerifiedAt: null })
      .where(eq(IdentityUser.id, owner.user.id));
    await expect(
      assertDomainFree(db, "x.soroi.dev", owner.workspace.id),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
