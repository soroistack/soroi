import { createAuth, google, password, pg } from "@soroi/auth";
import { tanstackStart } from "@soroi/auth/tanstack";
import { suiteOrigins } from "@soroi/suite/urls";
import { lockToBrowser } from "~/platform/browser-lock";
import { pool } from "~/platform/db";
import { accountEmail } from "~/platform/email";
import { env } from "~/platform/env";

export const ROLES = ["owner", "admin", "member"] as const;
export type Role = (typeof ROLES)[number];

export const googleEnabled = Boolean(
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET,
);

const email = accountEmail(env);

export const emailEnabled = email !== false;

// The suite's login service. The cookie covers every *.SOROI_DOMAIN app, and those apps
// read the same session and workspaces from this database.
export const auth = createAuth({
  url: env.BASE_URL,
  secret: env.AUTH_SECRET,
  db: pg(pool),
  framework: lockToBrowser(tanstackStart()),
  appName: "Soroi",
  methods: [
    password({ verifyEmail: true }),
    ...(googleEnabled
      ? [google(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET)]
      : []),
  ],
  email,
  // Without e-mail nobody can verify a new account, so only existing people sign in.
  access: emailEnabled ? "open" : "closed",
  cookie: { name: "soroi", domain: env.SOROI_DOMAIN },
  trustedOrigins: suiteOrigins(env.SOROI_DOMAIN),
  pages: {
    signIn: "/login",
    afterSignIn: "/",
    afterSignOut: "/login",
    error: "/login",
    verified: "/",
    acceptInvite: "/invite",
    resetPassword: "/reset-password",
    twoFactor: "/login/two-factor",
    twoFactorSetup: "/login/two-factor-setup",
  },
  twoFactor: { issuer: "Soroi", required: true },
  workspaces: { roles: ROLES },
  // Account makes no tokens. The module lets Security list and revoke the tokens of every app's phone and desktop apps.
  tokens: { prefix: "sa" },
  rateLimit: env.APP_ENV !== "test",
  devLogin: env.DEV_LOGIN,
});
