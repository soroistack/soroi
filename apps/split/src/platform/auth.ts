import { consoleEmail, createAuth, password, pg, resend } from "@soroi/auth";
import { tanstackStart } from "@soroi/auth/tanstack";
import { suiteOrigins } from "@soroi/suite/urls";
import { accountUrl } from "~/platform/account-links";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

export const ROLES = ["owner", "admin", "member"] as const;
export type Role = (typeof ROLES)[number];

// Soroi Account signs people in. Split reads the shared session cookie and the same
// users and workspaces from the suite's identity database.
export const auth = createAuth({
  url: env.BASE_URL,
  secret: env.AUTH_SECRET,
  db: pg(pool),
  framework: tanstackStart(),
  // In production this app's database role only reads the tables. Soroi Account migrates them.
  migrate: env.APP_ENV === "production" ? "manual" : "auto",
  appName: "Soroi Split",
  methods: [password({ verifyEmail: true })],
  // Account sends the sign-in e-mails. Split sends only the invites of people added by e-mail.
  email: env.RESEND_API_KEY
    ? { from: env.EMAIL_FROM, send: resend(env.RESEND_API_KEY) }
    : env.APP_ENV === "production"
      ? false
      : { from: env.EMAIL_FROM, send: consoleEmail() },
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
  // The phone app signs in with a workspace-bound API token. The own prefix keeps the token out of other suite apps.
  tokens: { prefix: "sp" },
  rateLimit: env.APP_ENV !== "test",
  devLogin: env.DEV_LOGIN,
});
