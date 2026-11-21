import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Loads modules against a valid production env: every dev-only fake must be out of reach.
const PRODUCTION_ENV = {
  APP_ENV: "production",
  VITE_APP_ENV: "production",
  BASE_URL: "https://dokkr.dev",
  POSTGRES_URL: "postgres://orbit:pw@localhost:5432/orbit_never_used",
  AUTH_SECRET: "p".repeat(44),
  ENCRYPTION_KEYS: `v1:${Buffer.alloc(32, 3).toString("base64")}`,
  OPERATOR_EMAILS: "ops@orbit.test",
  STRIPE_SECRET_KEY: "sk_live_not_a_real_key",
  STRIPE_WEBHOOK_SECRET: "whsec_not_real",
  VITE_STRIPE_PUBLISHABLE_KEY: "pk_live_not_real",
  RESEND_API_KEY: "re_not_real",
  GOOGLE_CLIENT_ID: "123.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "GOCSPX-not-real",
  // Empty registrar and assistant keys: production must not fill them with fakes.
  PORKBUN_API_KEY: "",
  PORKBUN_SECRET_KEY: "",
  INWX_USERNAME: "",
  INWX_PASSWORD: "",
  ANTHROPIC_API_KEY: "",
  ASSISTANT_FAKE_MODEL: "",
  HETZNER_API_BASE: "",
  AGENT_BINARY_PATH: "/nonexistent/orbit-agent",
};

describe("production has no reachable fake", () => {
  beforeEach(() => {
    vi.resetModules();
    for (const [name, value] of Object.entries(PRODUCTION_ENV)) {
      vi.stubEnv(name, value);
    }
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses no fake registrar without registrar keys", async () => {
    const { registrarsFromEnv } =
      await import("~/features/domains/server/registrars-from-env");
    expect(registrarsFromEnv()).toEqual({ porkbun: null, inwx: null });
  });

  it("offers no test card and charges through Stripe only", async () => {
    const { cardMode, testCardAllowed } =
      await import("~/features/billing/server/cards");
    const { chargeGatewayFromEnv } =
      await import("~/features/billing/server/charge-gateway-from-env");
    const { stripeGatewayFromEnv } =
      await import("~/features/billing/server/stripe-gateway-from-env");
    expect(testCardAllowed()).toBe(false);
    expect(cardMode()).toBe("stripe");
    expect(chargeGatewayFromEnv()).toBe(stripeGatewayFromEnv());
  });

  it("never uses the demo assistant model", async () => {
    const { demoModelAllowed } =
      await import("~/features/assistant/server/fake-model");
    const { getAssistantModel } =
      await import("~/features/assistant/server/model-config");
    expect(
      demoModelAllowed({ APP_ENV: "production", ASSISTANT_FAKE_MODEL: "1" }),
    ).toBe(false);
    expect(getAssistantModel()).toBeNull();
  });

  it("talks to the real Hetzner API", async () => {
    const { validateProjectToken } =
      await import("~/providers/hetzner/project-clients");
    const urls: string[] = [];
    const fetch = (input: RequestInfo | URL) => {
      urls.push(String(input instanceof Request ? input.url : input));
      return Promise.resolve(
        Response.json(
          { error: { code: "unauthorized", message: "no" } },
          {
            status: 401,
          },
        ),
      );
    };
    await validateProjectToken("not-a-token", { fetch });
    expect(urls.length).toBeGreaterThan(0);
    expect(
      urls.every((url) => url.startsWith("https://api.hetzner.cloud/v1/")),
    ).toBe(true);
  });

  it("refuses an app server while the agent is not built", async () => {
    const { prepareAppServer } =
      await import("~/features/apps/server/app-servers");
    await expect(
      prepareAppServer({ server: { memoryGb: 4, cores: 2 } }),
    ).rejects.toThrow(/App servers are not available/);
  });

  it("opens the superadmin panel only for a Google session", async () => {
    const { operatorAccessOf } =
      await import("~/features/admin/server/operator-role");
    const user = { email: "kaareloun@gmail.com", emailVerified: true };
    expect(
      operatorAccessOf({
        user,
        session: { loginMethod: "email", loginEmail: null },
      }),
    ).toEqual({ role: null, devBypass: false });
    expect(
      operatorAccessOf({
        user,
        session: { loginMethod: "google", loginEmail: "kaareloun@gmail.com" },
      }),
    ).toEqual({ role: "operator", devBypass: false });
  });

  it("starts without Google keys, and the superadmin dev bypass stays off", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    const { env } = await import("~/platform/env");
    const { superadminAccess } =
      await import("~/features/accounts/server/superadmin");
    expect(
      superadminAccess({
        user: { email: "kaareloun@gmail.com", emailVerified: true },
        session: { loginMethod: "email", loginEmail: null },
        appEnv: env.APP_ENV,
        googleConfigured: false,
      }),
    ).toEqual({ ok: false });
  });

  it("starts without Resend and never prints an email body", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const { sendEmail } = await import("~/features/email/server/send-email");
    await sendEmail({
      to: "owner@orbit.test",
      subject: "Reset your Dokkr password",
      text: "https://dokkr.dev/reset-password?token=secret-link",
    });
    const printed = [...warn.mock.calls, ...info.mock.calls].flat().join(" ");
    expect(printed).not.toContain("secret-link");
    expect(printed).toContain("Reset your Dokkr password");
  });

  it("refuses the fake Hetzner and the demo model at start", async () => {
    vi.stubEnv("HETZNER_API_BASE", "http://localhost:4010/v1");
    vi.stubEnv("ASSISTANT_FAKE_MODEL", "1");
    await expect(import("~/platform/env")).rejects.toThrow(
      /HETZNER_API_BASE[\s\S]*ASSISTANT_FAKE_MODEL/,
    );
  });

  it("refuses a Telegram bot without a chat for vulnerability alerts", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:not-real");
    vi.stubEnv("TELEGRAM_CHAT_ID", "");
    await expect(import("~/platform/env")).rejects.toThrow(
      /TELEGRAM_BOT_TOKEN\/TELEGRAM_CHAT_ID/,
    );
  });

  it("refuses the local app bucket endpoint at start", async () => {
    vi.stubEnv("APP_BUCKETS_S3_DEV_ENDPOINT", "http://localhost:4020");
    await expect(import("~/platform/env")).rejects.toThrow(
      /APP_BUCKETS_S3_DEV_ENDPOINT/,
    );
  });
});
