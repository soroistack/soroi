import { describe, expect, it } from "vitest";
import { parseServerEnv } from "~/platform/env-schema";

const key = (fill: number) => Buffer.alloc(32, fill).toString("base64");

// A complete, valid production env. Each test breaks one thing.
function productionEnv(overrides: Record<string, string | undefined> = {}) {
  return {
    APP_ENV: "production",
    VITE_APP_ENV: "production",
    NODE_ENV: "production",
    BASE_URL: "https://orbit.kaarel.dev",
    POSTGRES_URL: "postgres://orbit:pw@localhost:5432/orbit",
    AUTH_SECRET: "a".repeat(44),
    ENCRYPTION_KEYS: `v2:${key(2)},v1:${key(1)}`,
    OPERATOR_EMAILS: "ops@orbit.test",
    STRIPE_SECRET_KEY: "sk_live_abc",
    STRIPE_WEBHOOK_SECRET: "whsec_abc",
    VITE_STRIPE_PUBLISHABLE_KEY: "pk_live_abc",
    RESEND_API_KEY: "re_abc",
    GOOGLE_CLIENT_ID: "123.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "GOCSPX-abc",
    ...overrides,
  };
}

function problemsOf(overrides: Record<string, string | undefined>) {
  try {
    parseServerEnv(productionEnv(overrides));
    return "";
  } catch (error) {
    return (error as Error).message;
  }
}

describe("parseServerEnv in production", () => {
  it("accepts a complete production env", () => {
    const env = parseServerEnv(productionEnv());
    expect(env.APP_ENV).toBe("production");
  });

  it.each([
    [{ HETZNER_API_BASE: "http://localhost:4010/v1" }, /HETZNER_API_BASE/],
    [{ ASSISTANT_FAKE_MODEL: "1" }, /ASSISTANT_FAKE_MODEL/],
    [{ VITE_APP_ENV: "development" }, /VITE_APP_ENV/],
    [{ BASE_URL: "http://orbit.kaarel.dev" }, /BASE_URL/],
    [{ AUTH_SECRET: "short-but-16-chars" }, /AUTH_SECRET/],
    [{ ENCRYPTION_KEYS: "v1:not-a-key" }, /ENCRYPTION_KEYS/],
    [{ ENCRYPTION_KEYS: `v1:${key(1)},v1:${key(2)}` }, /appears twice/],
    [{ OPERATOR_EMAILS: "" }, /OPERATOR_EMAILS/],
    [{ GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" }, /GOOGLE_CLIENT_ID/],
    [{ GOOGLE_CLIENT_SECRET: "" }, /GOOGLE_CLIENT_ID/],
    [{ STRIPE_SECRET_KEY: "" }, /STRIPE_SECRET_KEY/],
    [{ STRIPE_SECRET_KEY: "sk_test_abc" }, /STRIPE_SECRET_KEY/],
    [{ VITE_STRIPE_PUBLISHABLE_KEY: "pk_test_abc" }, /PUBLISHABLE_KEY/],
    [{ STRIPE_WEBHOOK_SECRET: "" }, /STRIPE_WEBHOOK_SECRET/],
    [{ RESEND_API_KEY: "" }, /RESEND_API_KEY/],
    [
      { PORKBUN_API_KEY: "pk1_sb_x", PORKBUN_SECRET_KEY: "sk1_sb_x" },
      /sandbox/,
    ],
    [{ PORKBUN_API_KEY: "pk1_x", PORKBUN_SECRET_KEY: "sk1_x" }, /WEBHOOK/],
    [{ PORKBUN_API_KEY: "pk1_x" }, /set both/],
    [{ INWX_USERNAME: "u", INWX_PASSWORD: "p", INWX_OTE: "true" }, /OT&E/],
    [{ GITHUB_APP_ID: "123" }, /GITHUB_APP_PRIVATE_KEY/],
    [
      {
        GITHUB_APP_ID: "123",
        GITHUB_APP_PRIVATE_KEY: "pem",
        GITHUB_APP_SLUG: "orbit",
        GITHUB_WEBHOOK_SECRET: "s",
      },
      /user authorization/,
    ],
    [{ GITLAB_CLIENT_ID: "id" }, /GITLAB_CLIENT_ID/],
    [{ BACKUP_S3_BUCKETS: '{"fsn1":"orbit-backups"}' }, /BACKUP_S3_ACCESS_KEY/],
    [
      { BACKUP_S3_ENDPOINT_TEMPLATE: "http://minio:9000" },
      /BACKUP_S3_ENDPOINT_TEMPLATE/,
    ],
    [{ SENTRY_DSN: "not a url" }, /SENTRY_DSN/],
  ])("refuses %o", (overrides, message) => {
    expect(problemsOf(overrides)).toMatch(message);
  });

  it("lists every problem at once and never prints a value", () => {
    const message = problemsOf({
      HETZNER_API_BASE: "http://fake-hetzner.internal/v1",
      STRIPE_SECRET_KEY: "sk_test_secretvalue",
    });
    expect(message).toMatch(/HETZNER_API_BASE/);
    expect(message).toMatch(/STRIPE_SECRET_KEY/);
    expect(message).not.toContain("fake-hetzner.internal");
    expect(message).not.toContain("secretvalue");
  });

  it("accepts complete optional integrations", () => {
    expect(
      problemsOf({
        PORKBUN_API_KEY: "pk1_live",
        PORKBUN_SECRET_KEY: "sk1_live",
        PORKBUN_WEBHOOK_SECRET: "whs",
        INWX_USERNAME: "u",
        INWX_PASSWORD: "p",
        GITHUB_APP_ID: "1",
        GITHUB_APP_PRIVATE_KEY: "pem",
        GITHUB_APP_SLUG: "orbit",
        GITHUB_WEBHOOK_SECRET: "s",
        GITHUB_APP_CLIENT_ID: "Iv1.abc",
        GITHUB_APP_CLIENT_SECRET: "cs",
        BACKUP_S3_ACCESS_KEY: "a",
        BACKUP_S3_SECRET_KEY: "b",
        BACKUP_S3_BUCKETS: '{"fsn1":"orbit-backups-fsn1"}',
        SENTRY_DSN: "https://k@o1.ingest.de.sentry.io/1",
      }),
    ).toBe("");
  });

  it("refuses a production build that forgot APP_ENV", () => {
    expect(() => parseServerEnv(productionEnv({ APP_ENV: undefined }))).toThrow(
      /APP_ENV is not set/,
    );
  });
});

describe("parseServerEnv outside production", () => {
  it("allows the fakes in development", () => {
    const env = parseServerEnv({
      APP_ENV: "development",
      BASE_URL: "http://localhost:3010",
      POSTGRES_URL: "postgres://localhost/orbit",
      AUTH_SECRET: "dev-secret-dev-secret",
      ENCRYPTION_KEYS: `v1:${key(1)}`,
      HETZNER_API_BASE: "http://localhost:4010/v1",
      ASSISTANT_FAKE_MODEL: "1",
    });
    expect(env.HETZNER_API_BASE).toBe("http://localhost:4010/v1");
  });
});
