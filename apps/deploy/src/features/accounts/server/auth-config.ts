import type { BetterAuthOptions } from "better-auth";
import { mcp } from "better-auth/plugins";

// Options shared by the runtime auth and the schema-generation CLI. Keep both in step.
export const authOptions = {
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    // Dokkr has one owner. `pnpm owner:set` creates the account; nobody signs up.
    disableSignUp: true,
    minPasswordLength: 10,
  },
  user: {
    additionalFields: {},
  },
  session: {
    // Set only by the session create hook in auth.ts. `input: false` keeps clients from setting them.
    additionalFields: {
      // How this session signed in: "google", "github", "email" or null.
      loginMethod: { type: "string", required: false, input: false },
      // The verified email in Google's ID token for a Google sign-in. The superadmin check needs it.
      loginEmail: { type: "string", required: false, input: false },
    },
  },
  plugins: [
    // OAuth 2.1 for remote MCP clients. Dokkr's /oauth/authorize always asks for consent at /oauth/consent.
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
