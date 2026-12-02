import { describe, expect, it, vi } from "vitest";
import {
  assertRecentSignIn,
  needsStepUp,
} from "~/features/accounts/server/step-up";

describe("step-up", () => {
  it("accepts a sign-in of the last 15 minutes only", () => {
    const now = new Date();
    const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
    expect(() => assertRecentSignIn({ reauthAt: ago(14) }, now)).not.toThrow();
    expect(() => assertRecentSignIn({ reauthAt: ago(16) }, now)).toThrow();
    expect(() => assertRecentSignIn({ reauthAt: null }, now)).toThrow();
  });

  it("covers every procedure that approves, reveals or makes a secret", async () => {
    vi.stubEnv("POSTGRES_URL", "postgres://localhost/unused");
    vi.stubEnv("BASE_URL", "http://localhost:3000");
    vi.stubEnv(
      "ENCRYPTION_KEYS",
      `v1:${Buffer.alloc(32, 7).toString("base64")}`,
    );
    vi.stubEnv("AUTH_SECRET", "test-secret-test-secret-test-secret");
    const { appRouter } = await import("~/platform/root-router");
    const paths = Object.keys(appRouter._def.procedures);
    const sensitive = paths.filter((path) =>
      /(^|\.)(confirm|approve|reveal)|create\w*Token$/i.test(path),
    );
    expect(sensitive).toContain("operations.approve");
    expect(sensitive).toContain("operations.approveMany");
    expect(needsStepUp("apps.setCiTokenApps")).toBe(true);
    expect(needsStepUp("operations.rejectMany")).toBe(false);
    expect(sensitive.filter((path) => !needsStepUp(path))).toEqual([]);
    // A renamed procedure must not lose its check.
    for (const path of [
      "databases.revealCredentials",
      "appDatabases.reveal",
      "storageBoxes.revealPassword",
      "domains.revealAuthCode",
      "domains.confirmTransfer",
      "apps.createDeployToken",
      "apps.createCiToken",
      "apps.setCiTokenApps",
      "operations.approveMany",
    ]) {
      expect(paths).toContain(path);
    }
    vi.unstubAllEnvs();
    // It loads the whole router.
  }, 30_000);
});
