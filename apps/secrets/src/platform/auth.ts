import { consoleEmail, createAuth, password, pg } from "@kaaarel/auth";
import { tanstackStart } from "@kaaarel/auth/tanstack";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

export const ROLES = ["owner", "admin", "member"] as const;
export type Role = (typeof ROLES)[number];

// Login moves to the suite's central login service later. Until then each app signs people in itself.
export const auth = createAuth({
  url: env.BASE_URL,
  secret: env.AUTH_SECRET,
  db: pg(pool),
  framework: tanstackStart(),
  appName: "Kura",
  methods: [password({ verifyEmail: true })],
  email: { from: "Kura <no-reply@kura.test>", send: consoleEmail() },
  pages: {
    signIn: "/login",
    afterSignIn: "/",
    afterSignOut: "/login",
    error: "/login",
    verified: "/",
    acceptInvite: "/invite",
  },
  workspaces: { roles: ROLES },
  rateLimit: env.APP_ENV !== "test",
  devLogin: env.DEV_LOGIN,
});
