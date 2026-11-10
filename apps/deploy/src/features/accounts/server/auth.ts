import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { and, desc, eq } from "drizzle-orm";
import { authOptions } from "~/features/accounts/server/auth-config";
import * as authSchema from "~/features/accounts/server/auth-schema";
import { withHashedOAuthTokens } from "~/features/accounts/server/hashed-oauth-tokens";
import { sessionLoginFields } from "~/features/accounts/server/login-method";
import { sendEmail } from "~/features/email/server/send-email";
import { createPersonalWorkspace } from "~/features/workspaces/server/service";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

async function latestGoogleAccount(userId: string) {
  const [row] = await db
    .select({
      accountId: authSchema.account.accountId,
      idToken: authSchema.account.idToken,
    })
    .from(authSchema.account)
    .where(
      and(
        eq(authSchema.account.userId, userId),
        eq(authSchema.account.providerId, "google"),
      ),
    )
    .orderBy(desc(authSchema.account.updatedAt))
    .limit(1);
  return row ?? null;
}

const socialProviders = {
  ...(env.GITHUB_CLIENT_ID && {
    github: {
      clientId: env.GITHUB_CLIENT_ID,
      clientSecret: env.GITHUB_CLIENT_SECRET,
      disableImplicitSignUp: true,
    },
  }),
  ...(env.GOOGLE_CLIENT_ID && {
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      disableImplicitSignUp: true,
    },
  }),
};

export const auth = betterAuth({
  ...authOptions,
  baseURL: env.BASE_URL,
  secret: env.AUTH_SECRET,
  trustedOrigins: [env.BASE_URL],
  advanced: {
    // Secure, __Secure- prefixed cookies whenever Orbit runs on HTTPS. Production requires HTTPS.
    useSecureCookies: env.BASE_URL.startsWith("https://"),
    // Caddy replaces X-Forwarded-For with the real client IP, so the rate limits count per client.
    ipAddress: { ipAddressHeaders: ["x-forwarded-for"] },
  },
  database: withHashedOAuthTokens(
    drizzleAdapter(db, { provider: "pg", schema: authSchema }),
  ),
  // Per IP. Memory storage is enough while Orbit runs as one process.
  rateLimit: {
    enabled: true,
    storage: "memory",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 3600, max: 5 },
      "/request-password-reset": { window: 900, max: 3 },
      "/send-verification-email": { window: 900, max: 3 },
      "/change-password": { window: 60, max: 5 },
      // MCP dynamic client registration needs no sign-in, so it gets a tight limit.
      "/mcp/register": { window: 3600, max: 20 },
    },
  },
  emailAndPassword: {
    ...authOptions.emailAndPassword,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Reset your Orbit password",
        text: `Open this link to set a new password:\n${url}\n\nIf you did not ask for this, ignore this email.`,
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Confirm your email for Orbit",
        text: `Open this link to confirm your email:\n${url}`,
      });
    },
  },
  socialProviders,
  databaseHooks: {
    // Records how the session signed in. The superadmin panel accepts only Google sessions.
    session: {
      create: {
        before: async (session, context) => ({
          data: {
            ...session,
            ...(await sessionLoginFields(session.userId, context, {
              googleClientId: env.GOOGLE_CLIENT_ID,
              latestGoogleAccount,
            })),
          },
        }),
      },
    },
    user: {
      create: {
        after: async (user) => {
          await createPersonalWorkspace(db, user);
        },
      },
    },
  },
  // tanstackStartCookies must stay last.
  plugins: [...authOptions.plugins, tanstackStartCookies()],
});

export type Session = typeof auth.$Infer.Session;
