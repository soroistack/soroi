import { createAuth, google, password } from "@kaaarel/auth";
import { tanstackStart } from "@kaaarel/auth/tanstack";

export const auth = createAuth({
  url: process.env.BASE_URL ?? "http://localhost:3460",
  secret: process.env.AUTH_SECRET!,
  db: process.env.DATABASE_URL!,
  framework: tanstackStart(),
  appName: "Auth example",
  methods: [password({ verifyEmail: true }), google("fake-id", "fake-secret")],
  pages: {
    signIn: "/login",
    afterSignIn: "/app",
    afterSignOut: "/",
    error: "/login",
    verified: "/app",
    resetPassword: "/reset-password",
    twoFactor: "/login/two-factor",
    acceptInvite: "/invite",
  },
  twoFactor: true,
  workspaces: { roles: ["owner", "admin", "member"] },
  tokens: { prefix: "ex" },
  devLogin: "dev@example.test",
});
