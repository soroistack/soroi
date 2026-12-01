# @soroi/auth

Framework-agnostic, server-only auth for TypeScript apps. No UI, no client SDK, no runtime dependencies.

- Cookie sessions, Google, GitHub, e-mail and password, verification and reset e-mails
- Optional modules: two-factor (TOTP), workspaces with roles and invites, API tokens, MCP sign-in (OAuth server)
- Your app keeps its own pages. Functions return `{ ok, error }` with typed error codes.
- Any framework with a web `Request`; adapters for TanStack Start and Next.js
- Bun 1.2+ or Node 24.7+, PostgreSQL 13+

```ts
import { createAuth, google, password } from "@soroi/auth";

export const auth = createAuth({
  url: process.env.BASE_URL!,
  secret: process.env.AUTH_SECRET!,
  db: process.env.DATABASE_URL!,
  methods: [password(), google(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET)],
});

// any framework: Hono, Bun.serve, SvelteKit, … (TanStack Start and Next.js adapters drop the withRequest)
const api = auth.withRequest(request);
const result = await api.password.signIn({ email, password }); // set api.headers on the response, also after reads
if (!result.ok) showError(result.error); // "invalid_credentials" | "email_not_verified" | …
```

Docs: https://auth.kaarel.dev · For coding agents: [AGENTS.md](./AGENTS.md) and https://auth.kaarel.dev/llms-full.txt
