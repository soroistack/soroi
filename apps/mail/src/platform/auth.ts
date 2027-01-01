import { createAuth, password, pg } from "@soroi/auth";
import { tanstackStart } from "@soroi/auth/tanstack";
import { suiteOrigins } from "@soroi/suite/urls";
import { accountUrl } from "~/platform/account-links";
import { lockToBrowser } from "~/platform/browser-lock";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

export const ROLES = ["owner", "admin", "member"] as const;
export type Role = (typeof ROLES)[number];

export const auth = createAuth({
  url: env.BASE_URL,
  secret: env.AUTH_SECRET,
  db: pg(pool),
  framework: lockToBrowser(tanstackStart()),
  migrate: env.APP_ENV === "production" ? "manual" : "auto",
  appName: "Soroi Mail",
  methods: [password({ verifyEmail: true })],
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
});
