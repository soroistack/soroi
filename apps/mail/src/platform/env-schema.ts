import { z } from "zod/v4";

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
    MAIL_RELAY_SECRET: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().min(32).optional(),
    ),
    SOROI_DOMAIN: z.string().default("soroi.localhost"),
    DEV_LOGIN: z.string().optional(),
    MAIL_INBOUND_DOMAIN: z.string().default("in.mail.soroi.localhost"),
    SMTP_PORT: z.coerce.number().int().positive().optional(),
    SMTP_HOST: z.string().default("0.0.0.0"),
    SMTP_TLS_CERT: optional,
    SMTP_TLS_KEY: optional,
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
    GOOGLE_FAKE_URL: optional,
    FILES_DIR: z.string().default(".data/files"),
    S3_ENDPOINT: optional,
    S3_REGION: z.string().default("auto"),
    S3_BUCKET: optional,
    S3_PREFIX: z.string().default(""),
    S3_ACCESS_KEY_ID: optional,
    S3_SECRET_ACCESS_KEY: optional,
    S3_URI_STYLE: z.enum(["host", "path"]).default("host"),
    MAIL_QUOTA_GB: z.coerce.number().positive().default(20),
  })
  .refine((env) => !(env.APP_ENV === "production" && env.GOOGLE_FAKE_URL), {
    message: "GOOGLE_FAKE_URL is only for development and tests",
  })
  .refine((env) => env.APP_ENV !== "production" || env.MAIL_RELAY_SECRET, {
    message:
      "MAIL_RELAY_SECRET must be set, the same value as in Soroi Account",
  })
  .refine((env) => env.MAIL_RELAY_SECRET !== env.AUTH_SECRET, {
    message: "MAIL_RELAY_SECRET cannot be the same as AUTH_SECRET",
  });

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>) {
  return serverEnvSchema.parse(source);
}
