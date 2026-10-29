import { createIsomorphicFn } from "@tanstack/react-start";
import { z } from "zod/v4";

const appEnv = z
  .enum(["development", "test", "production"])
  .default("development");

const clientEnvSchema = z.object({
  VITE_APP_ENV: appEnv,
});

const commaList = z
  .string()
  .default("")
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );

const serverEnvSchema = z.object({
  ...clientEnvSchema.shape,
  APP_ENV: appEnv,
  PORT: z.string().optional(),
  BASE_URL: z
    .string()
    .startsWith("http")
    .refine((val) => !val.endsWith("/"), {
      message: "URL cannot end with a slash",
    }),
  POSTGRES_URL: z.url(),
  AUTH_SECRET: z.string().min(16),
  ENCRYPTION_KEYS: commaList.pipe(
    z.array(z.string().regex(/^v\d+:.+$/)).min(1),
  ),
  OPERATOR_EMAILS: commaList,
  GITHUB_CLIENT_ID: z.string().default(""),
  GITHUB_CLIENT_SECRET: z.string().default(""),
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  RESEND_API_KEY: z.string().default(""),
  EMAIL_FROM: z.string().default("Orbit <orbit@kaarel.dev>"),
  HETZNER_API_BASE: z.string().default(""),
});

type ClientEnv = z.infer<typeof clientEnvSchema>;
type ServerEnv = z.infer<typeof serverEnvSchema>;
type Env = ClientEnv & ServerEnv;

export const getEnv = createIsomorphicFn()
  .client(() => clientEnvSchema.parse(import.meta.env) as unknown as Env)
  .server(() => serverEnvSchema.parse(process.env) as unknown as Env);

export const env = getEnv();
