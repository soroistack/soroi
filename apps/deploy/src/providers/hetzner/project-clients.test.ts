import { beforeAll, describe, expect, it, vi } from "vitest";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";

beforeAll(() => {
  vi.stubEnv("BASE_URL", "http://localhost:3010");
  vi.stubEnv("POSTGRES_URL", "postgres://localhost:5432/unused");
  vi.stubEnv("AUTH_SECRET", "test-secret-test-secret-test-secret");
  vi.stubEnv("ENCRYPTION_KEYS", `v1:${Buffer.alloc(32).toString("base64")}`);
  vi.stubEnv("HETZNER_API_BASE", "http://fake.test/v1");
});

describe("validateProjectToken", () => {
  it("accepts a token Hetzner accepts", async () => {
    const { validateProjectToken } =
      await import("~/providers/hetzner/project-clients");
    const fake = createFakeHetzner({ token: "right-token" });
    expect(
      await validateProjectToken("right-token", { fetch: fake.fetch }),
    ).toEqual({ ok: true });
  });

  it("rejects a token Hetzner refuses, without echoing it", async () => {
    const { validateProjectToken } =
      await import("~/providers/hetzner/project-clients");
    const fake = createFakeHetzner({ token: "right-token" });
    const result = await validateProjectToken("wrong-token-123", {
      fetch: fake.fetch,
    });
    expect(result).toEqual({
      ok: false,
      reason: "the token is invalid or revoked",
    });
    expect(JSON.stringify(result)).not.toContain("wrong-token-123");
  });

  it("reports an unreachable API without throwing", async () => {
    const { validateProjectToken } =
      await import("~/providers/hetzner/project-clients");
    const failingFetch = () =>
      Promise.reject(new Error("connect ECONNREFUSED"));
    expect(await validateProjectToken("any", { fetch: failingFetch })).toEqual({
      ok: false,
      reason: "Hetzner could not be reached",
    });
  });
});
