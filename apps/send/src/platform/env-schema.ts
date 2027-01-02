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
  // Every app runs on a subdomain of this domain and shares the session cookie.
  SOROI_DOMAIN: z.string().default("soroi.localhost"),
  DEV_LOGIN: z.string().optional(),
  // Workspace ids that may send, with commas. "*" lets every workspace send.
  // Empty means nobody in production: one bad sender can get the whole SES account paused.
  SEND_WORKSPACES: z.string().default(""),
  // Amazon SES. Only production uses these. Development and tests never call AWS.
  SES_REGION: z.string().default("eu-central-1"),
  SES_ACCESS_KEY_ID: z.string().optional(),
  SES_SECRET_ACCESS_KEY: z.string().optional(),
  SES_CONFIGURATION_SET: z.string().optional(),
  // Events from any other SNS topic are refused.
  SES_SNS_TOPIC_ARN: z.string().optional(),
  SES_INBOUND_BUCKET: z.string().optional(),
  // The send rate of the SES account. A sandbox account has 1.
  SES_MAX_PER_SECOND: z.coerce.number().int().positive().default(10),
  // The local mail catcher (Mailroom or Mailpit). Development sends every e-mail here.
  SMTP_URL: z.string().default("smtp://127.0.0.1:1025"),
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>) {
  return serverEnvSchema.parse(source);
}
