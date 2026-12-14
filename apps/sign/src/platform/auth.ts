import type { AuthConfig } from "@soroi/auth";
import { createAuth, password, pg } from "@soroi/auth";
import { tanstackStart } from "@soroi/auth/tanstack";
import { suiteOrigins } from "@soroi/suite/urls";
import { accountUrl } from "~/platform/account-links";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

export const ROLES = ["owner", "admin", "member"] as const;
export type Role = (typeof ROLES)[number];

// Soroi Account signs people in. Files reads the shared session cookie and the same
// users and workspaces from the suite's identity database.
const config = {
  url: env.BASE_URL,
  secret: env.AUTH_SECRET,
  db: pg(pool),
  framework: tanstackStart(),
  // In production this app's database role only reads the tables. Soroi Account migrates them.
  migrate: env.APP_ENV === "production" ? "manual" : "auto",
  appName: "Soroi Sign",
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
  rateLimit: env.APP_ENV !== "test",
  devLogin: env.DEV_LOGIN,
} satisfies AuthConfig;

export const auth = createAuth(config);

// Burrow sends files with the API token it got from Files (`fi_`, scope "sign"). Only
// POST /api/import reads this one. The main `auth` never accepts tokens, so a token cannot
// open documents or anything else in Sign.
export const desktopAuth = createAuth({
  ...config,
  migrate: "manual",
  tokens: { prefix: "fi" },
});
