import { createAuth, google, password, resend } from "@kaaarel/auth";

export const auth = createAuth({
  url: process.env.BASE_URL!,
  secret: process.env.AUTH_SECRET!,
  db: process.env.DATABASE_URL!, // Bun. On Node: db: pg(pool)
  appName: "Leads",
  methods: [
    password(),
    google(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET),
  ],
  email: { from: "Leads <no-reply@leads.example>", send: resend(process.env.RESEND_API_KEY) },
  pages: { signIn: "/login", afterSignIn: "/app" },
  // framework: tanstackStart() or nextjs(), see the next step
});
