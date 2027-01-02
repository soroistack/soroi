import { z } from "zod/v4";

// The env schemas. Pure: `env.ts` is the only module that passes `process.env` in.

const appEnv = z
  .enum(["development", "test", "production"])
  .default("development");

const optional = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().optional(),
);

export const clientEnvSchema = z.object({
  VITE_APP_ENV: appEnv,
});

export const serverEnvSchema = z
  .object({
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
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
    GOOGLE_FAKE_URL: optional,
  })
  .refine((env) => !(env.APP_ENV === "production" && env.GOOGLE_FAKE_URL), {
    message: "GOOGLE_FAKE_URL is only for development and tests",
  });

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>) {
  return serverEnvSchema.parse(source);
}
