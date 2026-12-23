import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseServerEnv } from "~/platform/env-schema";

const key = (fill: number) => Buffer.alloc(32, fill).toString("base64");

// A complete, valid production env. Each test breaks one thing.
function productionEnv(overrides: Record<string, string | undefined> = {}) {
  return {
    APP_ENV: "production",
    VITE_APP_ENV: "production",
    NODE_ENV: "production",
    BASE_URL: "https://dokkr.dev",
    POSTGRES_URL: "postgres://dokkr:pw@localhost:5432/dokkr",
    AUTH_SECRET: "a".repeat(44),
    DEPLOY_RELAY_SECRET: "r".repeat(44),
    ENCRYPTION_KEYS: `v2:${key(2)},v1:${key(1)}`,
    OPERATOR_EMAILS: "ops@dokkr.test",
    STRIPE_SECRET_KEY: "sk_live_abc",
    STRIPE_WEBHOOK_SECRET: "whsec_abc",
    VITE_STRIPE_PUBLISHABLE_KEY: "pk_live_abc",
    RESEND_API_KEY: "re_abc",
    IDENTITY_DATABASE_URL: "postgres://deploy:pw@localhost:5432/soroi",
    SOROI_DOMAIN: "soroi.dev",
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
    [{ OFFSITE_S3_BUCKET: "dokkr-backups" }, /set all of them or none/],
    [
      {
        OFFSITE_S3_ENDPOINT: "http://fsn1.your-objectstorage.com",
        OFFSITE_S3_REGION: "fsn1",
        OFFSITE_S3_BUCKET: "dokkr-backups",
        OFFSITE_S3_ACCESS_KEY: "key",
        OFFSITE_S3_SECRET_KEY: "secret",
        OFFSITE_BACKUP_PASSPHRASE: "p".repeat(32),
      },
      /OFFSITE_S3_ENDPOINT must start with https/,
    ],
    [
      {
        OFFSITE_S3_ENDPOINT: "https://fsn1.your-objectstorage.com",
        OFFSITE_S3_REGION: "fsn1",
        OFFSITE_S3_BUCKET: "dokkr-backups",
        OFFSITE_S3_ACCESS_KEY: "key",
        OFFSITE_S3_SECRET_KEY: "secret",
        OFFSITE_BACKUP_PASSPHRASE: "short",
      },
      /OFFSITE_BACKUP_PASSPHRASE must be at least 24/,
    ],
  ])("refuses a half-set locked backup bucket %o", (overrides, pattern) => {
    expect(() => parseServerEnv(productionEnv(overrides))).toThrow(pattern);
  });

  it("starts without Stripe, Resend or operator emails", () => {
    const env = parseServerEnv(
      productionEnv({
        OPERATOR_EMAILS: "",
        STRIPE_SECRET_KEY: "",
        STRIPE_WEBHOOK_SECRET: "",
        VITE_STRIPE_PUBLISHABLE_KEY: "",
        RESEND_API_KEY: "",
      }),
    );
    expect(env.APP_ENV).toBe("production");
  });

  it.each([
    [{ HETZNER_API_BASE: "http://localhost:4010/v1" }, /HETZNER_API_BASE/],
    [
      { APP_BUCKETS_S3_DEV_ENDPOINT: "http://localhost:4020" },
      /APP_BUCKETS_S3_DEV_ENDPOINT/,
    ],
    [{ APP_BUCKETS_S3_ACCESS_KEY: "app-key" }, /APP_BUCKETS_S3_ACCESS_KEY/],
    [{ VITE_APP_ENV: "development" }, /VITE_APP_ENV/],
    [{ BASE_URL: "http://dokkr.dev" }, /BASE_URL/],
    [{ AUTH_SECRET: "short-but-16-chars" }, /AUTH_SECRET/],
    [{ DEPLOY_RELAY_SECRET: undefined }, /DEPLOY_RELAY_SECRET/],
    [{ ENCRYPTION_KEYS: "v1:not-a-key" }, /ENCRYPTION_KEYS/],
    [{ ENCRYPTION_KEYS: `v1:${key(1)},v1:${key(2)}` }, /appears twice/],
    [{ IDENTITY_DATABASE_URL: "" }, /IDENTITY_DATABASE_URL/],
    [{ SOROI_DOMAIN: "soroi.localhost" }, /SOROI_DOMAIN/],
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
        GITHUB_APP_SLUG: "dokkr",
        GITHUB_WEBHOOK_SECRET: "s",
      },
      /user authorization/,
    ],
    [{ GITLAB_CLIENT_ID: "id" }, /GITLAB_CLIENT_ID/],
    [{ BACKUP_S3_BUCKETS: '{"fsn1":"dokkr-backups"}' }, /BACKUP_S3_ACCESS_KEY/],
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
      IDENTITY_DATABASE_URL: "",
    });
    expect(message).toMatch(/HETZNER_API_BASE/);
    expect(message).toMatch(/IDENTITY_DATABASE_URL/);
    expect(message).not.toContain("fake-hetzner.internal");
  });

  it("never prints a short AUTH_SECRET", () => {
    const message = problemsOf({ AUTH_SECRET: "short-secretvalue" });
    expect(message).toMatch(/AUTH_SECRET/);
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
        GITHUB_APP_SLUG: "dokkr",
        GITHUB_WEBHOOK_SECRET: "s",
        GITHUB_APP_CLIENT_ID: "Iv1.abc",
        GITHUB_APP_CLIENT_SECRET: "cs",
        BACKUP_S3_ACCESS_KEY: "a",
        BACKUP_S3_SECRET_KEY: "b",
        BACKUP_S3_BUCKETS: '{"fsn1":"dokkr-backups-fsn1"}',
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
      POSTGRES_URL: "postgres://localhost/dokkr",
      AUTH_SECRET: "dev-secret-dev-secret-dev-secret-dev",
      ENCRYPTION_KEYS: `v1:${key(1)}`,
      HETZNER_API_BASE: "http://localhost:4010/v1",
    });
    expect(env.HETZNER_API_BASE).toBe("http://localhost:4010/v1");
  });
});

// The marker makes TanStack's import protection fail `vite build` when the file reaches the browser bundle.
describe("server env stays out of the browser bundle", () => {
  it.each(["src/platform/env.ts", "src/platform/env-schema.ts"])(
    "%s is marked server-only",
    (path) => {
      expect(readFileSync(path, "utf8")).toMatch(
        /^import "@tanstack\/react-start\/server-only";$/m,
      );
    },
  );

  it("client-env imports only zod", () => {
    const imports = [
      ...readFileSync("src/platform/client-env.ts", "utf8").matchAll(
        /from "([^"]+)"/g,
      ),
    ].map((match) => match[1]);
    expect(imports).toEqual(["zod/v4"]);
  });
});
