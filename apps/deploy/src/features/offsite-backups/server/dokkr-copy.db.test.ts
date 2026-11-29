import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const databaseUrl = process.env.TEST_DATABASE_URL;
const PASSPHRASE = "dokkr-copy-passphrase-marker-0123";

describe.skipIf(!databaseUrl)("Dokkr's own locked copy (database)", () => {
  let m: Awaited<ReturnType<typeof loadModules>>;
  const config = {
    s3: {
      endpoint: "https://fsn1.your-objectstorage.com",
      region: "fsn1",
      accessKey: "AKTEST",
      secretKey: "secret",
      uriStyle: "host" as const,
    },
    bucket: "dokkr-test-backups",
    passphrase: PASSPHRASE,
  };

  async function loadModules() {
    const { db, pool } = await import("~/platform/db");
    const drizzle = await import("drizzle-orm");
    const service = await import("~/features/offsite-backups/server/service");
    const { OffsiteCopy } =
      await import("~/features/offsite-backups/server/schema");
    return { db, pool, drizzle, service, OffsiteCopy };
  }

  const rows = () =>
    m.db
      .select()
      .from(m.OffsiteCopy)
      .where(
        m.drizzle.and(
          m.drizzle.like(m.OffsiteCopy.objectKey, "dokkr/2031-%"),
          m.drizzle.isNull(m.OffsiteCopy.instanceId),
        ),
      )
      .orderBy(m.OffsiteCopy.createdAt);

  beforeAll(async () => {
    vi.stubEnv("POSTGRES_URL", databaseUrl ?? "");
    vi.stubEnv("BASE_URL", "http://localhost:3000");
    vi.stubEnv("AUTH_SECRET", "test-secret-test-secret-test-secret");
    vi.stubEnv(
      "ENCRYPTION_KEYS",
      `v1:${Buffer.alloc(32, 7).toString("base64")}`,
    );
    vi.stubEnv("APP_ENV", "test");
    m = await loadModules();
  });

  afterAll(async () => {
    await m.db
      .delete(m.OffsiteCopy)
      .where(m.drizzle.like(m.OffsiteCopy.objectKey, "dokkr/2031-%"));
    await m.pool.end();
    vi.unstubAllEnvs();
  });

  it("uploads once a night, cleans up, and records failures without the passphrase", async () => {
    const cleaned: string[] = [];
    const uploads: string[] = [];
    const deps = (status: number | null, fail?: string) => ({
      makeEncryptedDump: (passphrase: string) => {
        if (fail) return Promise.reject(new Error(`${fail} ${passphrase}`));
        return Promise.resolve({
          path: "/tmp/dokkr.dump.gpg",
          cleanup: () => {
            cleaned.push("/tmp/dokkr.dump.gpg");
            return Promise.resolve();
          },
        });
      },
      putFile: (url: string) => {
        uploads.push(url);
        return Promise.resolve({ status, sizeBytes: 2048 });
      },
    });

    const night1 = new Date("2031-03-01T01:20:00Z");
    expect(
      await m.service.copyDokkrDatabase(
        db(),
        { config, now: night1 },
        deps(200),
      ),
    ).toMatchObject({ status: "uploaded", sizeBytes: 2048 });
    expect(new URL(uploads[0] ?? "").pathname).toBe(
      "/dokkr/2031-03-01T0120.dump.gpg",
    );
    expect(cleaned).toHaveLength(1);
    // Once a night.
    expect(
      await m.service.copyDokkrDatabase(
        db(),
        { config, now: new Date("2031-03-01T05:00:00Z") },
        deps(200),
      ),
    ).toBeNull();

    expect(
      await m.service.copyDokkrDatabase(
        db(),
        { config, now: new Date("2031-03-02T01:20:00Z") },
        deps(403),
      ),
    ).toMatchObject({ status: "failed", error: "The upload answered 403." });
    const failed = await m.service.copyDokkrDatabase(
      db(),
      { config, now: new Date("2031-03-03T01:20:00Z") },
      deps(200, "pg_dump failed:"),
    );
    expect(failed?.error).toContain("[redacted]");
    expect(JSON.stringify(await rows())).not.toContain(PASSPHRASE);
    expect((await rows()).map((row) => row.status)).toEqual([
      "uploaded",
      "failed",
      "failed",
    ]);
  });

  function db() {
    return m.db;
  }
});
