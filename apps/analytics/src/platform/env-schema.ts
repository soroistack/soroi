import { z } from "zod/v4";

const flag = z
  .string()
  .default("")
  .transform((value) => value === "1" || value === "true");

export const serverEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.string().default("3014"),
  GLANCE_URL: z
    .string()
    .default("http://localhost:3014")
    .transform((value) => value.replace(/\/+$/, "")),
  BETTER_AUTH_SECRET: z.string().min(32),
  GLANCE_OPEN_SIGNUP: flag,
  APP_ENV: z.enum(["development", "production"]).default("development"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(raw: Record<string, string | undefined>) {
  return serverEnvSchema.parse(raw);
}
