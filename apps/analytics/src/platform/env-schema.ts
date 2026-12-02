import { z } from "zod/v4";

export const serverEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.string().default("3014"),
  BASE_URL: z
    .string()
    .default("http://analytics.soroi.localhost:3014")
    .transform((value) => value.replace(/\/+$/, "")),
  // The suite's identity database (the "auth" schema that Soroi Account owns).
  IDENTITY_DATABASE_URL: z.string().min(1),
  AUTH_SECRET: z.string().min(32),
  // Every app runs on a subdomain of this domain and shares the session cookie.
  SOROI_DOMAIN: z.string().default("soroi.localhost"),
  APP_ENV: z.enum(["development", "production"]).default("development"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(raw: Record<string, string | undefined>) {
  return serverEnvSchema.parse({
    ...raw,
    // Production on Dokkr still sets the old name GLANCE_URL. Drop this fallback after it sets BASE_URL.
    BASE_URL: raw.BASE_URL ?? raw.GLANCE_URL,
  });
}
