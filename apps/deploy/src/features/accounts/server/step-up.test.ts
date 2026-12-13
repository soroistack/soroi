import { describe, expect, it, vi } from "vitest";
import {
  assertApprovalStepUp,
  assertRecentSignIn,
  isApprovalPath,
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

  it("asks for an Account check on approvals only on the all_2fa level", () => {
    const now = new Date();
    const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
    for (const level of ["off", "paid", "all"] as const) {
      expect(() =>
        assertApprovalStepUp(level, { reauthAt: null }, null, now),
      ).not.toThrow();
    }
    expect(() =>
      assertApprovalStepUp("all_2fa", { reauthAt: null }, null, now),
    ).toThrow();
    expect(() =>
      assertApprovalStepUp("all_2fa", { reauthAt: ago(20) }, null, now),
    ).toThrow();
    expect(() =>
      assertApprovalStepUp("all_2fa", { reauthAt: ago(2) }, null, now),
    ).not.toThrow();
  });

  it("lets each Account check approve once on the all_2fa level", () => {
    const now = new Date();
    const checkedAt = new Date(now.getTime() - 60_000);
    expect(() =>
      assertApprovalStepUp("all_2fa", { reauthAt: checkedAt }, checkedAt, now),
    ).toThrow();
    const newer = new Date(now.getTime() - 10_000);
    expect(() =>
      assertApprovalStepUp("all_2fa", { reauthAt: newer }, checkedAt, now),
    ).not.toThrow();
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
    const checked = (path: string) => needsStepUp(path) || isApprovalPath(path);
    expect(needsStepUp("apps.setCiTokenApps")).toBe(true);
    expect(needsStepUp("workspaces.setApprovalLevel")).toBe(true);
    expect(isApprovalPath("operations.approveMany")).toBe(true);
    expect(isApprovalPath("servers.confirm")).toBe(true);
    expect(checked("operations.rejectMany")).toBe(false);
    expect(sensitive.filter((path) => !checked(path))).toEqual([]);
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
      "workspaces.setApprovalLevel",
    ]) {
      expect(paths).toContain(path);
    }
    vi.unstubAllEnvs();
    // It loads the whole router.
  }, 30_000);
});
