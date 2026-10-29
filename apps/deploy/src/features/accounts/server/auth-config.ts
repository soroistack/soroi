import type { BetterAuthOptions } from "better-auth";
import { mcp } from "better-auth/plugins";

// Options shared by the runtime auth and the schema-generation CLI. Keep both in step.
export const authOptions = {
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 10,
  },
  user: {
    additionalFields: {},
  },
  plugins: [
    // OAuth 2.1 for remote MCP clients. Orbit's /oauth/authorize always asks for consent at /oauth/consent.
    mcp({
      loginPage: "/sign-in",
      oidcConfig: {
        loginPage: "/sign-in",
        consentPage: "/oauth/consent",
        requirePKCE: true,
        allowPlainCodeChallengeMethod: false,
        // offline_access gives agents a refresh token, so they do not sign in again every hour.
        defaultScope: "openid offline_access",
        refreshTokenExpiresIn: 30 * 24 * 60 * 60,
      },
    }),
  ],
} satisfies Partial<BetterAuthOptions>;
