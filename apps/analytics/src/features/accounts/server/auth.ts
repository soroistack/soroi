import { createAuth, password, pg } from "@soroi/auth";
import { tanstackStart } from "@soroi/auth/tanstack";
import { suiteOrigins } from "@soroi/suite/urls";
import pgLib from "pg";
import { accountUrl } from "~/features/accounts/account-links";
import { env } from "~/platform/env";

// The suite's identity database. Soroi Account signs people in and owns these tables;
// Analytics only reads the shared session cookie, the user and the active workspace.
export const identityPool = new pgLib.Pool({
  connectionString: env.IDENTITY_DATABASE_URL,
  options: "-c timezone=UTC",
  max: 5,
});

export const auth = createAuth({
  url: env.BASE_URL,
  secret: env.AUTH_SECRET,
  db: pg(identityPool),
  framework: tanstackStart(),
  appName: "Soroi Analytics",
  methods: [password()],
  // Account sends the auth e-mails.
  email: false,
  cookie: { name: "soroi", domain: env.SOROI_DOMAIN },
  trustedOrigins: suiteOrigins(env.SOROI_DOMAIN),
  pages: {
    signIn: accountUrl("/login"),
    afterSignOut: accountUrl("/login"),
    error: accountUrl("/login"),
    acceptInvite: accountUrl("/invite"),
  },
  workspaces: { roles: ["owner", "admin", "member"] },
  migrate: "manual",
});
