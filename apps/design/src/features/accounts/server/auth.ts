import { APIError, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { signupAllowed } from "~/features/accounts/accounts";
import { authOptions } from "~/features/accounts/server/auth-config";
import * as authSchema from "~/features/accounts/server/auth-schema";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

export const auth = betterAuth({
  ...authOptions,
  baseURL: env.BASE_URL,
  secret: env.AUTH_SECRET,
  trustedOrigins: [env.BASE_URL],
  advanced: { useSecureCookies: env.BASE_URL.startsWith("https://") },
  database: drizzleAdapter(db, { provider: "pg", schema: authSchema }),
  rateLimit: {
    enabled: env.APP_ENV !== "test",
    storage: "memory",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 3600, max: 10 },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          if (!signupAllowed(user.email, env.SIGNUP_EMAIL_DOMAINS)) {
            throw new APIError("FORBIDDEN", {
              message: "Sign-up is closed for this e-mail domain.",
            });
          }
        },
      },
    },
  },
  plugins: [tanstackStartCookies()],
});
