import { z } from "zod/v4";

// The env schemas. Pure: `env.ts` is the only module that passes `process.env` in.

const appEnv = z
  .enum(["development", "test", "production"])
  .default("development");

export const clientEnvSchema = z.object({
  VITE_APP_ENV: appEnv,
});

export const serverEnvSchema = z.object({
  ...clientEnvSchema.shape,
  APP_ENV: appEnv,
  BASE_URL: z
    .string()
    .startsWith("http")
    .refine((value) => !value.endsWith("/"), {
      message: "BASE_URL cannot end with a slash",
    }),
  PORT: z.string().optional(),
  POSTGRES_URL: z.string().startsWith("postgres"),
  AUTH_SECRET: z.string().min(32),
  // Signs relay tokens for Deploy only. Every app holds AUTH_SECRET, so one broken app could
  // otherwise act on servers as the person. It also ties a login to its browser (browser-lock.ts).
  // Without it, agents cannot reach Deploy and the browser lock is off.
  DEPLOY_RELAY_SECRET: z.string().min(32).optional(),
  MAIL_RELAY_SECRET: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(32).optional(),
  ),
  // Every app runs on a subdomain of this domain and shares the session cookie.
  SOROI_DOMAIN: z.string().default("soroi.localhost"),
  DEV_LOGIN: z.string().optional(),
  // Google sign-in turns on only when both are set.
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  // Either key turns on the auth e-mails, and with them public sign-up and password reset.
  SOROI_SEND_KEY: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("Soroi <no-reply@soroi.dev>"),
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>) {
  return serverEnvSchema.parse({
    ...source,
    // Dokkr sets DATABASE_URL for the app that owns the database.
    POSTGRES_URL: source.POSTGRES_URL ?? source.DATABASE_URL,
  });
}
