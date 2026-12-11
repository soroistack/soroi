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
  // Files go to an S3 bucket when S3_BUCKET is set (Soroi Deploy sets the S3_* values when it
  // attaches a bucket). Without a bucket they go to FILES_DIR on disk: local dev and self-hosting.
  FILES_DIR: z.string().default(".data/sign"),
  S3_ENDPOINT: z.string().startsWith("http").optional(),
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: z.string().optional(),
  S3_PREFIX: z.string().default(""),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  // "path" for MinIO and other servers without bucket subdomains.
  S3_URI_STYLE: z.enum(["host", "path"]).default("host"),
  // The container is built in memory, so files stay small.
  SIGN_MAX_FILE_MB: z.coerce.number().positive().default(50),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("Soroi Sign <no-reply@soroi.dev>"),
  // Smart-ID needs a relying party contract with SK ID Solutions. Outside production the SK demo
  // service is the default. Production without these hides Smart-ID.
  SMART_ID_URL: z.string().startsWith("http").optional(),
  SMART_ID_RP_UUID: z.string().optional(),
  SMART_ID_RP_NAME: z.string().optional(),
  // RFC 3161 time-stamps make a Smart-ID signature long-term valid. SK's demo service outside production.
  SIGN_TSA_URL: z.string().startsWith("http").optional(),
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>) {
  return serverEnvSchema.parse(source);
}
