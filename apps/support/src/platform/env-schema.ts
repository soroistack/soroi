import { z } from "zod/v4";

// The env schemas. Pure: `env.ts` is the only module that passes `process.env` in.

const appEnv = z
  .enum(["development", "test", "production"])
  .default("development");

const optionalText = z
  .string()
  .optional()
  .transform((value) => value || undefined);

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
  // E-mail out: replies to customers and notices of new questions. Without a key,
  // production sends nothing and development prints the e-mails.
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("Soroi Support <no-reply@soroi.dev>"),
  // E-mail in: an inbox gets <email name>@INBOUND_EMAIL_DOMAIN. Resend receives the mail
  // and posts it to /api/email/inbound, signed with RESEND_WEBHOOK_SECRET.
  INBOUND_EMAIL_DOMAIN: z.string().default("support.soroi.localhost"),
  RESEND_WEBHOOK_SECRET: z.string().optional(),
  // The Meta app behind Messenger, Instagram and WhatsApp. Without these four the channels are off.
  META_APP_ID: optionalText,
  META_APP_SECRET: optionalText,
  // Any long random text. Meta sends it back once, when the webhook is set up.
  META_WEBHOOK_VERIFY_TOKEN: optionalText,
  // 32 random bytes in base64. Encrypts the channel tokens in the database.
  CHANNEL_TOKEN_KEY: z
    .string()
    .optional()
    .transform((value) => value || undefined)
    .refine((value) => !value || Buffer.from(value, "base64").length === 32, {
      message: "CHANNEL_TOKEN_KEY must be 32 bytes in base64",
    }),
  // The Facebook Login for Business configuration for Pages.
  META_LOGIN_CONFIG_ID: optionalText,
  // The Embedded Signup configuration for WhatsApp numbers.
  META_WHATSAPP_CONFIG_ID: optionalText,
  // Set to "true" only after Meta approves the Human Agent feature.
  META_HUMAN_AGENT: z
    .string()
    .optional()
    .transform((value) => value === "true"),
  // Local work and tests: the address of scripts/fake-meta. Takes the place of every Meta address.
  META_FAKE_URL: optionalText,
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>) {
  const parsed = serverEnvSchema.parse(source);
  if (parsed.APP_ENV === "production" && parsed.META_FAKE_URL)
    throw new Error("META_FAKE_URL is for local work only.");
  return parsed;
}
