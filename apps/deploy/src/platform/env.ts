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
});

type ClientEnv = z.infer<typeof clientEnvSchema>;
type ServerEnv = z.infer<typeof serverEnvSchema>;
type Env = ClientEnv & ServerEnv;

export const getEnv = createIsomorphicFn()
  .client(() => clientEnvSchema.parse(import.meta.env) as unknown as Env)
  .server(() => serverEnvSchema.parse(process.env) as unknown as Env);

export const env = getEnv();
