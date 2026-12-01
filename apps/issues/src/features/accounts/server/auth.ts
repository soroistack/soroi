import { createAuth, password, pg } from "@soroi/auth";
import { tanstackStart } from "@soroi/auth/tanstack";
import { suiteOrigins } from "@soroi/suite/urls";
import { accountUrl } from "~/platform/account-links";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

// Soroi Account signs people in, creates workspaces and sends invites. Issues reads the shared
// session cookie and the same users, workspaces and roles from the suite's identity database.
export const auth = createAuth({
  url: env.BASE_URL,
  secret: env.AUTH_SECRET,
  db: pg(pool),
  framework: tanstackStart(),
  // In production this app's database role only reads the tables. Soroi Account migrates them.
  migrate: env.APP_ENV === "production" ? "manual" : "auto",
  appName: "Soroi Issues",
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
  workspaces: { roles: ["owner", "admin", "member"] },
  rateLimit: env.APP_ENV !== "test",
  devLogin: env.DEV_LOGIN,
});
