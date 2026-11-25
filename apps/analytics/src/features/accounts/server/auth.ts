import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { authOptions } from "~/features/accounts/server/auth-config";
import * as authSchema from "~/features/accounts/server/auth-schema";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

export const auth = betterAuth({
  ...authOptions,
  baseURL: env.GLANCE_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.GLANCE_URL],
  database: drizzleAdapter(db, { provider: "pg", schema: authSchema }),
  session: { expiresIn: 60 * 60 * 24 * 30 },
  plugins: [tanstackStartCookies()],
});
