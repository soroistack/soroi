import { z } from "zod/v4";

// The env schemas. Pure: `env.ts` is the only module that passes `process.env` in.

const appEnv = z
  .enum(["development", "test", "production"])
  .default("development");

// Compose files pass an unset value as "".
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
    // Mail in: every mailbox gets <secret name>@MAIL_INBOUND_DOMAIN. The receiver listens on SMTP_PORT.
    MAIL_INBOUND_DOMAIN: z.string().default("in.mail.soroi.localhost"),
    SMTP_PORT: z.coerce.number().int().positive().optional(),
    SMTP_HOST: z.string().default("0.0.0.0"),
    SMTP_TLS_CERT: optional,
    SMTP_TLS_KEY: optional,
    // Mail out: the Google OAuth client. Without it nobody can connect Gmail for sending.
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
    // The local fake of Google (scripts/fake-google.ts), in place of every Google host.
    GOOGLE_FAKE_URL: optional,
    // The raw messages, encrypted. Soroi Deploy sets the S3 values when a bucket is attached.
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
  });

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>) {
  return serverEnvSchema.parse(source);
}
