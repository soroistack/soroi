import { createAuth, google, password } from "@kaaarel/auth";
import { nextjs } from "@kaaarel/auth/next";

export const auth = createAuth({
  url: process.env.BASE_URL ?? "http://localhost:3470",
  secret: process.env.AUTH_SECRET!,
  db: process.env.DATABASE_URL!,
  framework: nextjs(),
  appName: "Next example",
  methods: [password({ verifyEmail: true }), google("fake-id", "fake-secret")],
  pages: { signIn: "/login", afterSignIn: "/app", afterSignOut: "/login", error: "/login", verified: "/app" },
  tokens: true,
  devLogin: "dev@example.test",
});
