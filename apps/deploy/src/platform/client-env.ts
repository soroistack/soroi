import { z } from "zod/v4";

// The only env values the browser gets: VITE_* values that Vite bakes into the bundle.
// Server settings live in env-schema.ts, which is server-only. Never import it from here.

export const appEnvSchema = z
  .enum(["development", "test", "production"])
  .default("development");

export const clientEnvSchema = z.object({
  VITE_APP_ENV: appEnvSchema,
  VITE_STRIPE_PUBLISHABLE_KEY: z.string().default(""),
  // Browser error reports. Used only when VITE_APP_ENV is production.
  VITE_SENTRY_DSN: z.string().default(""),
});

// import.meta.env is missing in plain Node scripts (migrations, seeds), hence the fallback.
// VITE_SOROI_DOMAIN is read in suite-domain.ts: alone there, Vite folds its dev fallback out of the bundle.
const viteEnv = import.meta.env as ImportMetaEnv | undefined;

export const clientEnv = clientEnvSchema.parse(viteEnv ?? {});
