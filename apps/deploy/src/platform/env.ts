import { createIsomorphicFn } from "@tanstack/react-start";
import { z } from "zod/v4";

const appEnv = z
  .enum(["development", "test", "production"])
  .default("development");

const clientEnvSchema = z.object({
  VITE_APP_ENV: appEnv,
  VITE_STRIPE_PUBLISHABLE_KEY: z.string().default(""),
});

const commaList = z
  .string()
  .default("")
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );

// An empty variable means "use the default", not 0.
const optionalNumber = z
  .string()
  .optional()
  .transform((value) => (value ? Number(value) : undefined));

const serverEnvSchema = z.object({
  ...clientEnvSchema.shape,
  APP_ENV: appEnv,
  PORT: z.string().optional(),
  BASE_URL: z
    .string()
    .startsWith("http")
    .refine((val) => !val.endsWith("/"), {
      message: "URL cannot end with a slash",
    }),
  POSTGRES_URL: z.url(),
  AUTH_SECRET: z.string().min(16),
  ENCRYPTION_KEYS: commaList.pipe(
    z.array(z.string().regex(/^v\d+:.+$/)).min(1),
  ),
  OPERATOR_EMAILS: commaList,
  GITHUB_CLIENT_ID: z.string().default(""),
  GITHUB_CLIENT_SECRET: z.string().default(""),
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  RESEND_API_KEY: z.string().default(""),
  EMAIL_FROM: z.string().default("Orbit <orbit@kaarel.dev>"),
  HETZNER_API_BASE: z.string().default(""),
  // How often the resource mirror lists every Hetzner project. Each run costs about 13 requests per project.
  RESOURCE_SYNC_INTERVAL_MS: optionalNumber.pipe(
    z.number().int().min(10_000).default(120_000),
  ),
  // Empty disables Stripe. In development the billing page then offers a test card.
  STRIPE_SECRET_KEY: z.string().default(""),
  STRIPE_WEBHOOK_SECRET: z.string().default(""),
  ORBIT_MARKUP_PCT: optionalNumber.pipe(
    z.number().min(0).max(1000).default(20),
  ),
  DEFAULT_SPEND_CAP_CENTS: optionalNumber.pipe(
    z.number().int().min(0).default(5000),
  ),
  // Empty disables the in-app assistant. The panel then shows "not configured".
  ANTHROPIC_API_KEY: z.string().default(""),
  ASSISTANT_MODEL: z.string().default("claude-sonnet-5-5"),
  // Claude API cost per workspace and calendar month, in US cents.
  ASSISTANT_MONTHLY_BUDGET_CENTS: optionalNumber.pipe(
    z.number().int().min(0).default(500),
  ),
  // "1" uses a scripted demo model instead of Claude. Only when APP_ENV is development.
  ASSISTANT_FAKE_MODEL: z.string().default(""),
  // Managed database backups. Object Storage buckets and keys are made in the Hetzner Console only.
  // The keys cover the whole backups project. Each database also gets its own repository cipher pass.
  BACKUP_S3_ACCESS_KEY: z.string().default(""),
  BACKUP_S3_SECRET_KEY: z.string().default(""),
  // JSON map of location to bucket, e.g. {"fsn1":"orbit-backups-fsn1"}. Databases are offered only there.
  BACKUP_S3_BUCKETS: z
    .string()
    .default("{}")
    .transform((value, ctx) => {
      try {
        return JSON.parse(value || "{}") as unknown;
      } catch {
        ctx.addIssue({
          code: "custom",
          message: "BACKUP_S3_BUCKETS is not JSON.",
        });
        return z.NEVER;
      }
    })
    .pipe(z.record(z.string(), z.string().min(3))),
  BACKUP_S3_ENDPOINT_TEMPLATE: z
    .string()
    .default("https://{location}.your-objectstorage.com"),
  // "path" for MinIO in development. Hetzner Object Storage uses "host".
  BACKUP_S3_URI_STYLE: z.enum(["host", "path"]).default("host"),
  // Path of the compiled database agent that /api/agent/binary serves.
  AGENT_BINARY_PATH: z.string().default("agent/dist/orbit-agent"),
  // The Orbit GitHub App for app deploys. Empty disables GitHub: the UI shows "GitHub not configured".
  GITHUB_APP_ID: z.string().default(""),
  // PEM. Literal "\n" sequences are allowed.
  GITHUB_APP_PRIVATE_KEY: z.string().default(""),
  GITHUB_APP_SLUG: z.string().default(""),
  GITHUB_WEBHOOK_SECRET: z.string().default(""),
  // Optional. With them, the install callback checks that the user can see the installation.
  GITHUB_APP_CLIENT_ID: z.string().default(""),
  GITHUB_APP_CLIENT_SECRET: z.string().default(""),
  // GitLab OAuth app (scopes api, read_user). Empty disables GitLab.
  GITLAB_CLIENT_ID: z.string().default(""),
  GITLAB_CLIENT_SECRET: z.string().default(""),
  GITLAB_BASE_URL: z.url().default("https://gitlab.com"),
  // Domain buying. Porkbun sells most TLDs, INWX .ee, .fi and TLDs Porkbun lacks.
  // Empty keys in development use in-memory fake registrars. Production refuses to sell then.
  PORKBUN_API_KEY: z.string().default(""),
  PORKBUN_SECRET_KEY: z.string().default(""),
  // Sandbox keys (pk1_sb_…) use the same URL.
  PORKBUN_BASE_URL: z.url().default("https://api.porkbun.com/api/json/v3"),
  // The signing secret Porkbun returned for the /api/webhooks/porkbun endpoint.
  PORKBUN_WEBHOOK_SECRET: z.string().default(""),
  INWX_USERNAME: z.string().default(""),
  INWX_PASSWORD: z.string().default(""),
  // "true" uses the INWX OT&E test system.
  INWX_OTE: z
    .string()
    .default("")
    .transform((value) => value === "true" || value === "1"),
  // Selling price = registrar cost in EUR + this percentage + the fixed amount, rounded up.
  DOMAIN_MARKUP_PCT: optionalNumber.pipe(
    z.number().min(0).max(1000).default(15),
  ),
  DOMAIN_MARKUP_FIXED_CENTS: optionalNumber.pipe(
    z.number().int().min(0).default(200),
  ),
  // Euros per US dollar for Porkbun prices. Operators can override it in the admin console.
  USD_EUR_RATE: optionalNumber.pipe(z.number().min(0.1).max(10).default(0.93)),
  // Default per-workspace cap on domain purchases and renewals over 365 days.
  DOMAIN_YEARLY_CAP_CENTS: optionalNumber.pipe(
    z.number().int().min(0).default(30_000),
  ),
  // Operators get an email when a registrar's prepaid balance drops below this.
  REGISTRAR_LOW_BALANCE_EUR: optionalNumber.pipe(
    z.number().min(0).default(100),
  ),
});

type ClientEnv = z.infer<typeof clientEnvSchema>;
type ServerEnv = z.infer<typeof serverEnvSchema>;
type Env = ClientEnv & ServerEnv;

export const getEnv = createIsomorphicFn()
  .client(() => clientEnvSchema.parse(import.meta.env) as unknown as Env)
  .server(() => serverEnvSchema.parse(process.env) as unknown as Env);

export const env = getEnv();
