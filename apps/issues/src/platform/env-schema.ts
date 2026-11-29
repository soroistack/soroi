import { z } from "zod/v4";

export const serverEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.string().default("3017"),
  BASE_URL: z
    .string()
    .default("http://issues.soroi.localhost:3017")
    .transform((value) => value.replace(/\/+$/, "")),
  AUTH_SECRET: z.string().min(32),
  APP_ENV: z.enum(["development", "test", "production"]).default("development"),
  // Every app runs on a subdomain of this domain and shares the session cookie.
  SOROI_DOMAIN: z.string().default("soroi.localhost"),
  DEV_LOGIN: z.string().optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(raw: Record<string, string | undefined>) {
  return serverEnvSchema.parse(raw);
}
