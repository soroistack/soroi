import { createAuth, password, pg } from "@soroi/auth";
import { tanstackStart } from "@soroi/auth/tanstack";
import { suiteOrigins } from "@soroi/suite/urls";
import { accountUrl } from "~/platform/account-links";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

export const ROLES = ["owner", "admin", "member"] as const;

// Soroi Account signs people in. APIs reads the shared session cookie and the same
// users and workspaces from the suite's identity database.
export const auth = createAuth({
  url: env.BASE_URL,
  secret: env.AUTH_SECRET,
  db: pg(pool),
  framework: tanstackStart(),
  // In production this app's database role only reads the tables. Soroi Account migrates them.
  migrate: env.APP_ENV === "production" ? "manual" : "auto",
  appName: "Soroi APIs",
  methods: [password({ verifyEmail: true })],
  // Account sends the auth e-mails.
  email: false,
  cookie: { name: "soroi", domain: env.SOROI_DOMAIN },
  trustedOrigins: suiteOrigins(env.SOROI_DOMAIN),
  pages: {
    signIn: accountUrl("/login"),
    afterSignIn: "/",
    afterSignOut: accountUrl("/login"),
    error: accountUrl("/login"),
    verified: "/",
    acceptInvite: accountUrl("/invite"),
  },
  workspaces: { roles: ROLES },
  // Roundtrip signs in with a workspace-bound API token. The own prefix keeps the token out of other suite apps.
  tokens: { prefix: "ap" },
  rateLimit: env.APP_ENV !== "test",
  devLogin: env.DEV_LOGIN,
});
