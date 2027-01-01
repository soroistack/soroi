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
  // Where channel bridges reach the services. Only tests and demos point these at fake servers.
  TELEGRAM_API_URL: z.string().default("https://api.telegram.org"),
  DISCORD_API_URL: z.string().default("https://discord.com/api/v10"),
  SLACK_API_URL: z.string().default("https://slack.com"),
  DEV_LOGIN: z.string().optional(),
  FILES_DIR: z.string().default(".data/files"),
  // Optional. The key of KLIPY's GIF search. Without it there is no GIF button.
  KLIPY_API_KEY: z.string().optional(),
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>) {
  return serverEnvSchema.parse(source);
}
