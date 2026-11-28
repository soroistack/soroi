import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { genericOAuth } from "better-auth/plugins/generic-oauth";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { count, eq } from "drizzle-orm";
import { authOptions } from "~/features/accounts/server/auth-config";
import * as authSchema from "~/features/accounts/server/auth-schema";
import { authSecret } from "~/features/accounts/server/auth-secret";
import { oauthConfigs, providerById } from "~/features/accounts/server/oidc";
import { namespaces } from "~/features/repos/server/schema";
import { db } from "~/platform/db";
import { dialect } from "~/platform/dialect";
import { env } from "~/platform/env";

export const auth = betterAuth({
  ...authOptions,
  baseURL: env.PLAINGIT_URL,
  secret: authSecret(),
  trustedOrigins: [env.PLAINGIT_URL],
  advanced: { useSecureCookies: env.PLAINGIT_URL.startsWith("https://") },
  database: drizzleAdapter(db, {
    provider: dialect === "pg" ? "pg" : "sqlite",
    schema: authSchema,
  }),
  session: { expiresIn: 60 * 60 * 24 * 30 },
  // Email sign-up rules live in accounts/server/service.ts, its only caller. OIDC sign-ups follow
  // the hook below.
  rateLimit: { enabled: false },
  databaseHooks: {
    user: {
      create: {
        // The first account of an instance is its admin. A new account from Google or Proton
        // needs open sign-up; the provider's claims never set isAdmin or theme.
        before: async (user, ctx) => {
          const providerId: unknown = ctx?.params?.providerId;
          const provider =
            typeof providerId === "string"
              ? providerById(providerId)
              : undefined;
          const [row] = await db.select({ n: count() }).from(authSchema.user);
          const first = (row?.n ?? 0) === 0;
          if (
            provider &&
            !provider.ownSignups &&
            !first &&
            !env.PLAINGIT_OPEN_SIGNUP
          )
            throw new APIError("FORBIDDEN", { message: "signup_closed" });
          return { data: { ...user, isAdmin: first, theme: "system" } };
        },
        after: async (user) => {
          const slug = String(
            (user as { username?: string }).username ?? user.name,
          );
          // better-auth wrote the user in its own call, so a transaction cannot hold both rows.
          // A failed namespace removes the user again, so no account is left without one.
          try {
            await db.insert(namespaces).values({
              slug,
              kind: "user",
              displayName: slug,
              userId: user.id,
            });
          } catch (error) {
            await db
              .delete(authSchema.user)
              .where(eq(authSchema.user.id, user.id));
            throw error;
          }
        },
      },
    },
  },
  plugins: [
    ...authOptions.plugins,
    ...(oauthConfigs.length > 0
      ? [genericOAuth({ config: oauthConfigs })]
      : []),
    tanstackStartCookies(),
  ],
});
