import { consoleEmail, createAuth, google, password, pg } from "@soroi/auth";
import { tanstackStart } from "@soroi/auth/tanstack";
import { suiteOrigins } from "@soroi/suite/urls";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

export const ROLES = ["owner", "admin", "member"] as const;
export type Role = (typeof ROLES)[number];

export const googleEnabled = Boolean(
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET,
);

// The suite's login service. The cookie covers every *.SOROI_DOMAIN app, and those apps
// read the same session and workspaces from this database.
export const auth = createAuth({
  url: env.BASE_URL,
  secret: env.AUTH_SECRET,
  db: pg(pool),
  framework: tanstackStart(),
  appName: "Soroi",
  methods: [
    password({ verifyEmail: true }),
    ...(googleEnabled
      ? [google(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET)]
      : []),
  ],
  email: { from: "Soroi <no-reply@soroi.dev>", send: consoleEmail() },
  cookie: { name: "soroi", domain: env.SOROI_DOMAIN },
  trustedOrigins: suiteOrigins(env.SOROI_DOMAIN),
  pages: {
    signIn: "/login",
    afterSignIn: "/",
    afterSignOut: "/login",
    error: "/login",
    verified: "/",
    acceptInvite: "/invite",
    twoFactor: "/login/two-factor",
  },
  twoFactor: { issuer: "Soroi" },
  workspaces: { roles: ROLES },
  rateLimit: env.APP_ENV !== "test",
  devLogin: env.DEV_LOGIN,
});
