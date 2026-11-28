import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("owner account (database)", () => {
  let m: Awaited<ReturnType<typeof loadModules>>;
  const email = `owner-${randomUUID()}@dokkr.test`;
  const hash = (password: string) => Promise.resolve(`hashed:${password}`);

  async function loadModules() {
    const { db, pool } = await import("~/platform/db");
    const drizzle = await import("drizzle-orm");
    const authSchema = await import("~/features/accounts/server/auth-schema");
    const workspaces = await import("~/features/workspaces/server/schema");
    const { setOwnerAccount } =
      await import("~/features/accounts/server/owner-account");
    return { db, pool, drizzle, authSchema, workspaces, setOwnerAccount };
  }

  async function ownerRows() {
    const { db, drizzle, authSchema, workspaces } = m;
    const [owner] = await db
      .select()
      .from(authSchema.user)
      .where(drizzle.eq(authSchema.user.email, email));
    if (!owner) return null;
    const accounts = await db
      .select()
      .from(authSchema.account)
      .where(drizzle.eq(authSchema.account.userId, owner.id));
    const members = await db
      .select()
      .from(workspaces.WorkspaceMember)
      .where(drizzle.eq(workspaces.WorkspaceMember.userId, owner.id));
    return { owner, accounts, members };
  }

  beforeAll(async () => {
    vi.stubEnv("POSTGRES_URL", databaseUrl ?? "");
    vi.stubEnv("BASE_URL", "http://localhost:3000");
    vi.stubEnv("AUTH_SECRET", "test-secret-test-secret");
    vi.stubEnv(
      "ENCRYPTION_KEYS",
      `v1:${Buffer.alloc(32, 7).toString("base64")}`,
    );
    vi.stubEnv("APP_ENV", "test");
    m = await loadModules();
  });

  afterAll(async () => {
    const rows = await ownerRows();
    if (rows) {
      const { db, drizzle, authSchema, workspaces } = m;
      const ids = rows.members.map((member) => member.workspaceId);
      await db
        .delete(authSchema.user)
        .where(drizzle.eq(authSchema.user.id, rows.owner.id));
      if (ids.length > 0) {
        await db
          .delete(workspaces.Workspace)
          .where(drizzle.inArray(workspaces.Workspace.id, ids));
      }
    }
    await m.pool.end();
    vi.unstubAllEnvs();
  });

  it("creates a verified owner with a password and one workspace", async () => {
    const result = await m.setOwnerAccount(
      m.db,
      { email: email.toUpperCase(), name: "Kaarel", password: "first-pass-1" },
      hash,
    );
    expect(result).toMatchObject({ ok: true, created: true });
    const rows = await ownerRows();
    expect(rows?.owner.emailVerified).toBe(true);
    expect(rows?.accounts).toEqual([
      expect.objectContaining({
        providerId: "credential",
        password: "hashed:first-pass-1",
      }),
    ]);
    expect(rows?.members).toHaveLength(1);
    const { getQuotaStatus } =
      await import("~/features/billing/server/service");
    const quota = await getQuotaStatus(
      m.db,
      rows?.members[0]?.workspaceId ?? "",
    );
    expect(quota.limits).toMatchObject({ servers: 25, dedicatedCpu: true });
  });

  it("sets a new password on a second run and adds no workspace", async () => {
    const result = await m.setOwnerAccount(
      m.db,
      { email, name: "Kaarel", password: "second-pass-2" },
      hash,
    );
    expect(result).toMatchObject({ ok: true, created: false });
    const rows = await ownerRows();
    expect(rows?.accounts.map((row) => row.password)).toEqual([
      "hashed:second-pass-2",
    ]);
    expect(rows?.members).toHaveLength(1);
  });

  it("refuses sign-up: the owner script is the only way in", async () => {
    const { auth } = await import("~/features/accounts/server/auth");
    const stranger = `stranger-${randomUUID()}@dokkr.test`;
    await expect(
      auth.api.signUpEmail({
        body: {
          name: "Stranger",
          email: stranger,
          password: "stranger-pass-1",
        },
      }),
    ).rejects.toThrow();
    const rows = await m.db
      .select()
      .from(m.authSchema.user)
      .where(m.drizzle.eq(m.authSchema.user.email, stranger));
    expect(rows).toEqual([]);
  });

  it("refuses a short password before it touches the database", async () => {
    const result = await m.setOwnerAccount(
      m.db,
      { email: `short-${email}`, name: "x", password: "short" },
      hash,
    );
    expect(result).toEqual({ ok: false, reason: "short_password" });
  });
});
