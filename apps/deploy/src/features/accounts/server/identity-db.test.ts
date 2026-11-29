import { afterEach, describe, expect, it, vi } from "vitest";

describe("identity database", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  // Deploy must start and answer /api/health while Soroi Account's database is down.
  it("opens no connection until the first query", async () => {
    vi.stubEnv("BASE_URL", "http://localhost:3010");
    vi.stubEnv("POSTGRES_URL", "postgres://localhost:1/deploy_never_used");
    vi.stubEnv("IDENTITY_DATABASE_URL", "postgres://localhost:1/soroi_down");
    vi.stubEnv("AUTH_SECRET", "s".repeat(40));
    vi.stubEnv(
      "ENCRYPTION_KEYS",
      `v1:${Buffer.alloc(32, 1).toString("base64")}`,
    );
    const { identityConnection, closeIdentityConnection } =
      await import("~/features/accounts/server/identity-db");
    const { pool } = await identityConnection();
    expect(pool.totalCount).toBe(0);
    await expect(pool.query("select 1")).rejects.toThrow();
    await closeIdentityConnection();
  });
});
