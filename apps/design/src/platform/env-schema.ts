import { z } from "zod/v4";

// The env schemas. Pure: `env.ts` is the only module that passes `process.env` in.

const appEnv = z
  .enum(["development", "test", "production"])
  .default("development");

export const clientEnvSchema = z.object({
  VITE_APP_ENV: appEnv,
});

const commaList = z
  .string()
  .default("")
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );

export const serverEnvSchema = z.object({
  ...clientEnvSchema.shape,
  APP_ENV: appEnv,
  BASE_URL: z
    .string()
    .startsWith("http")
    .refine((value) => !value.endsWith("/"), {
      message: "BASE_URL cannot end with a slash",
    }),
  POSTGRES_URL: z.url(),
  AUTH_SECRET: z.string().min(16),
  // E-mail domains that may sign up, e.g. "versioon.ee". Empty lets anyone sign up.
  SIGNUP_EMAIL_DOMAINS: commaList,
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>) {
  const env = serverEnvSchema.parse(source);
  if (env.APP_ENV === "production" && env.AUTH_SECRET.startsWith("dev-")) {
    throw new Error("Set a real AUTH_SECRET in production.");
  }
  return env;
}
