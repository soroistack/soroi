import { z } from "zod/v4";

// The env schemas and the production rules. Pure: `env.ts` is the only module that passes `process.env` in.

const appEnv = z
  .enum(["development", "test", "production"])
  .default("development");

export const clientEnvSchema = z.object({
  VITE_APP_ENV: appEnv,
  VITE_STRIPE_PUBLISHABLE_KEY: z.string().default(""),
  // Browser error reports. Used only when VITE_APP_ENV is production.
  VITE_SENTRY_DSN: z.string().default(""),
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

export const serverEnvSchema = z.object({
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
  // Soroi Account's database (schema "auth"): users, workspaces, members and the shared sessions.
  // Empty outside production uses POSTGRES_URL, so tests keep both in one database.
  IDENTITY_DATABASE_URL: z.string().default(""),
  // The suite's cookie domain, e.g. soroi.dev. The "soroi" session cookie is shared with every app on it.
  SOROI_DOMAIN: z.string().min(1).default("soroi.localhost"),
  // Signs GitHub install state. @soroi/auth needs at least 32 characters.
  AUTH_SECRET: z.string().min(32),
  ENCRYPTION_KEYS: commaList.pipe(
    z.array(z.string().regex(/^v\d+:.+$/)).min(1),
  ),
  // Who gets operator alert emails (low registrar balance, failed refunds). It gives no console access:
  // only the hard-coded superadmin (features/accounts/server/superadmin.ts) opens /admin.
  OPERATOR_EMAILS: commaList,
  RESEND_API_KEY: z.string().default(""),
  EMAIL_FROM: z.string().default("Dokkr <hello@dokkr.dev>"),
  HETZNER_API_BASE: z.string().default(""),
  // How often the resource mirror lists every Hetzner project. Each run costs about 13 requests per project.
  RESOURCE_SYNC_INTERVAL_MS: optionalNumber.pipe(
    z.number().int().min(10_000).default(120_000),
  ),
  // Empty disables Stripe. In development the billing page then offers a test card.
  STRIPE_SECRET_KEY: z.string().default(""),
  STRIPE_WEBHOOK_SECRET: z.string().default(""),
  // The server type and location Dokkr itself runs on, e.g. cx23 and hel1. The superadmin's
  // costs page then adds it. Empty leaves it out.
  DOKKR_SERVER_TYPE: z
    .string()
    .regex(/^[a-z0-9-]*$/)
    .default(""),
  DOKKR_SERVER_LOCATION: z
    .string()
    .regex(/^[a-z0-9-]*$/)
    .default(""),
  DOKKR_MARKUP_PCT: optionalNumber.pipe(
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
  // JSON map of location to bucket, e.g. {"fsn1":"dokkr-backups-fsn1"}. Databases are offered only there.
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
  AGENT_BINARY_PATH: z.string().default("agent/dist/dokkr-agent"),
  // The Dokkr GitHub App for app deploys. Empty disables GitHub: the UI shows "GitHub not configured".
  GITHUB_APP_ID: z.string().default(""),
  // PEM. Literal "\n" sequences are allowed.
  GITHUB_APP_PRIVATE_KEY: z.string().default(""),
  GITHUB_APP_SLUG: z.string().default(""),
  GITHUB_WEBHOOK_SECRET: z.string().default(""),
  // With them, the install callback checks that the user can see the installation. Production requires them.
  GITHUB_APP_CLIENT_ID: z.string().default(""),
  GITHUB_APP_CLIENT_SECRET: z.string().default(""),
  // GitLab OAuth app (scopes api, read_user). Empty disables GitLab.
  GITLAB_CLIENT_ID: z.string().default(""),
  GITLAB_CLIENT_SECRET: z.string().default(""),
  GITLAB_BASE_URL: z.url().default("https://gitlab.com"),
  // Vulnerability alerts (features/vulnerabilities). A GitHub token raises the API limit for release dates
  // and Bun advisories from 60 to 5000 requests an hour; any token with public read access works.
  VULNERABILITY_GITHUB_TOKEN: z.string().default(""),
  // Telegram messages for new critical patches. Empty turns them off; the page works without them.
  TELEGRAM_BOT_TOKEN: z.string().default(""),
  TELEGRAM_CHAT_ID: z.string().default(""),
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
  // The locked backup bucket: Hetzner Object Storage with Object Lock in COMPLIANCE mode. Every app
  // database and Dokkr's own database are copied there each night. Empty: Dokkr adds no database.
  OFFSITE_S3_ENDPOINT: z.string().default(""),
  OFFSITE_S3_REGION: z.string().default(""),
  OFFSITE_S3_BUCKET: z.string().default(""),
  OFFSITE_S3_ACCESS_KEY: z.string().default(""),
  OFFSITE_S3_SECRET_KEY: z.string().default(""),
  // "path" for MinIO in tests. Hetzner Object Storage uses "host".
  OFFSITE_S3_URI_STYLE: z.enum(["host", "path"]).default("host"),
  // gpg passphrase for the copies. Without it nobody can read a copy, so keep it in a password manager.
  OFFSITE_BACKUP_PASSPHRASE: z.string().default(""),
  // App buckets: S3 keys of a separate Hetzner project that holds only app buckets, never the backup keys.
  // They open every bucket in that project. Both empty turns app buckets off.
  APP_BUCKETS_S3_ACCESS_KEY: z.string().default(""),
  APP_BUCKETS_S3_SECRET_KEY: z.string().default(""),
  // Development only: one endpoint for every location, e.g. `pnpm s3:fake` on http://localhost:4020.
  APP_BUCKETS_S3_DEV_ENDPOINT: z.string().default(""),
  // Server error reports. Used only when APP_ENV is production. Empty turns Sentry off.
  SENTRY_DSN: z.string().default(""),
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

function isBase64Key(encoded: string) {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return false;
  try {
    return atob(encoded).length === 32;
  } catch {
    return false;
  }
}

function encryptionKeyProblems(entries: string[]) {
  const problems: string[] = [];
  const versions = new Set<string>();
  for (const entry of entries) {
    const [version = "", encoded = ""] = entry.split(":");
    if (!isBase64Key(encoded)) {
      problems.push(
        `ENCRYPTION_KEYS: key "${version}" must be 32 random bytes, base64-encoded.`,
      );
    }
    if (versions.has(version)) {
      problems.push(`ENCRYPTION_KEYS: version "${version}" appears twice.`);
    }
    versions.add(version);
  }
  return problems;
}

function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function pairProblem(name: string, first: string, second: string) {
  return Boolean(first) !== Boolean(second)
    ? [`${name}: set both values or neither.`]
    : [];
}

// Every rule that keeps fakes, test keys and weak secrets out of production. Messages name the variable, never its value.
export function productionEnvProblems(env: ServerEnv) {
  const problems: string[] = [];
  const need = (ok: boolean, message: string) => {
    if (!ok) problems.push(message);
  };

  need(
    env.VITE_APP_ENV === "production",
    "VITE_APP_ENV must be production when APP_ENV is production.",
  );
  need(
    env.BASE_URL.startsWith("https://"),
    "BASE_URL must start with https://.",
  );
  need(
    env.AUTH_SECRET.length >= 32,
    "AUTH_SECRET must be at least 32 characters (openssl rand -base64 32).",
  );
  problems.push(...encryptionKeyProblems(env.ENCRYPTION_KEYS));
  need(
    env.IDENTITY_DATABASE_URL !== "",
    "IDENTITY_DATABASE_URL must be set: Soroi Account's database signs people in.",
  );
  need(
    env.SOROI_DOMAIN !== "localhost" &&
      !env.SOROI_DOMAIN.endsWith(".localhost"),
    "SOROI_DOMAIN must be the public suite domain, e.g. soroi.dev.",
  );

  // Fakes and dev-only switches.
  need(
    env.HETZNER_API_BASE === "",
    "HETZNER_API_BASE must be empty: it points Dokkr at the fake Hetzner API.",
  );
  need(
    env.ASSISTANT_FAKE_MODEL === "",
    "ASSISTANT_FAKE_MODEL must be empty: the demo model is for development only.",
  );
  need(
    env.APP_BUCKETS_S3_DEV_ENDPOINT === "",
    "APP_BUCKETS_S3_DEV_ENDPOINT must be empty: it points app buckets at a local fake.",
  );

  // Telegram alerts need both the bot and the chat. One alone sends nothing.
  problems.push(
    ...pairProblem(
      "TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID",
      env.TELEGRAM_BOT_TOKEN,
      env.TELEGRAM_CHAT_ID,
    ),
  );

  // Registrars: production keys only. Without keys, domain buying is off.
  problems.push(
    ...pairProblem(
      "PORKBUN_API_KEY/PORKBUN_SECRET_KEY",
      env.PORKBUN_API_KEY,
      env.PORKBUN_SECRET_KEY,
    ),
  );
  need(
    !env.PORKBUN_API_KEY.startsWith("pk1_sb_") &&
      !env.PORKBUN_SECRET_KEY.startsWith("sk1_sb_"),
    "PORKBUN_API_KEY/PORKBUN_SECRET_KEY must not be sandbox keys.",
  );
  need(
    !env.PORKBUN_API_KEY || env.PORKBUN_WEBHOOK_SECRET !== "",
    "PORKBUN_WEBHOOK_SECRET must be set when Porkbun is configured.",
  );
  problems.push(
    ...pairProblem(
      "INWX_USERNAME/INWX_PASSWORD",
      env.INWX_USERNAME,
      env.INWX_PASSWORD,
    ),
  );
  need(!env.INWX_OTE, "INWX_OTE must be off: OT&E is the INWX test system.");

  // Half-configured integrations fail later at run time. Refuse them at start.
  problems.push(
    ...pairProblem(
      "GITHUB_APP_CLIENT_ID/GITHUB_APP_CLIENT_SECRET",
      env.GITHUB_APP_CLIENT_ID,
      env.GITHUB_APP_CLIENT_SECRET,
    ),
    ...pairProblem(
      "GITLAB_CLIENT_ID/GITLAB_CLIENT_SECRET",
      env.GITLAB_CLIENT_ID,
      env.GITLAB_CLIENT_SECRET,
    ),
    ...pairProblem(
      "BACKUP_S3_ACCESS_KEY/BACKUP_S3_SECRET_KEY",
      env.BACKUP_S3_ACCESS_KEY,
      env.BACKUP_S3_SECRET_KEY,
    ),
  );
  need(
    !env.GITHUB_APP_ID ||
      Boolean(
        env.GITHUB_APP_PRIVATE_KEY &&
        env.GITHUB_APP_SLUG &&
        env.GITHUB_WEBHOOK_SECRET,
      ),
    "GITHUB_APP_PRIVATE_KEY, GITHUB_APP_SLUG and GITHUB_WEBHOOK_SECRET must be set with GITHUB_APP_ID.",
  );
  // Without user authorization, a guessed installation ID could be claimed in its first hour.
  need(
    !env.GITHUB_APP_ID || env.GITHUB_APP_CLIENT_ID !== "",
    "GITHUB_APP_CLIENT_ID and GITHUB_APP_CLIENT_SECRET must be set with GITHUB_APP_ID (user authorization during install).",
  );
  need(
    isHttpsUrl(env.GITLAB_BASE_URL),
    "GITLAB_BASE_URL must start with https://.",
  );
  need(
    Object.keys(env.BACKUP_S3_BUCKETS).length === 0 ||
      env.BACKUP_S3_ACCESS_KEY !== "",
    "BACKUP_S3_ACCESS_KEY must be set when BACKUP_S3_BUCKETS lists buckets.",
  );
  need(
    env.BACKUP_S3_ENDPOINT_TEMPLATE.startsWith("https://"),
    "BACKUP_S3_ENDPOINT_TEMPLATE must start with https://.",
  );
  const offsite = [
    env.OFFSITE_S3_ENDPOINT,
    env.OFFSITE_S3_REGION,
    env.OFFSITE_S3_BUCKET,
    env.OFFSITE_S3_ACCESS_KEY,
    env.OFFSITE_S3_SECRET_KEY,
    env.OFFSITE_BACKUP_PASSPHRASE,
  ];
  need(
    offsite.every(Boolean) || !offsite.some(Boolean),
    "OFFSITE_S3_* and OFFSITE_BACKUP_PASSPHRASE: set all of them or none.",
  );
  need(
    env.OFFSITE_S3_ENDPOINT === "" || isHttpsUrl(env.OFFSITE_S3_ENDPOINT),
    "OFFSITE_S3_ENDPOINT must start with https://.",
  );
  need(
    env.OFFSITE_BACKUP_PASSPHRASE === "" ||
      env.OFFSITE_BACKUP_PASSPHRASE.length >= 24,
    "OFFSITE_BACKUP_PASSPHRASE must be at least 24 characters (openssl rand -base64 32).",
  );
  problems.push(
    ...pairProblem(
      "APP_BUCKETS_S3_ACCESS_KEY/APP_BUCKETS_S3_SECRET_KEY",
      env.APP_BUCKETS_S3_ACCESS_KEY,
      env.APP_BUCKETS_S3_SECRET_KEY,
    ),
  );
  need(
    env.APP_BUCKETS_S3_ACCESS_KEY === "" ||
      env.APP_BUCKETS_S3_ACCESS_KEY !== env.OFFSITE_S3_ACCESS_KEY,
    "APP_BUCKETS_S3_ACCESS_KEY must not be the backup key: app servers receive it.",
  );
  need(
    env.SENTRY_DSN === "" || isHttpsUrl(env.SENTRY_DSN),
    "SENTRY_DSN must be an https URL or empty.",
  );
  return problems;
}

// Parses the server env. In production it also refuses every unsafe setting at once, so a bad deploy fails at start.
export function parseServerEnv(source: Record<string, string | undefined>) {
  if (!source.APP_ENV && source.NODE_ENV === "production") {
    throw new Error(
      "APP_ENV is not set. Set APP_ENV=production (or development for a local build).",
    );
  }
  const env = serverEnvSchema.parse(source);
  if (env.APP_ENV === "production") {
    const problems = productionEnvProblems(env);
    if (problems.length > 0) {
      throw new Error(
        `Dokkr refuses to start in production:\n- ${problems.join("\n- ")}`,
      );
    }
  }
  return env;
}
