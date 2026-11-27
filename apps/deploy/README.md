# Dokkr

Deploy your apps to your own Hetzner server: push to GitHub and it builds, ships with zero downtime and serves
HTTPS. Many small apps share one server, each can get its own Postgres, and every database is copied each night,
encrypted, to a locked Object Storage bucket that nobody can delete from for 30 days. One owner, your own
Hetzner token, no billing. Test install: https://dokkr.kaarel.dev

Go live: [docs/deploy-todo.md](./docs/deploy-todo.md) (copy-paste steps). Background: [docs/mvp.md](./docs/mvp.md).
Rules for contributors and AI agents: [AGENTS.md](./AGENTS.md). Visual design: [DESIGN.md](./DESIGN.md).

Dokkr started as Dokkr, a hosted multi-tenant console. That version is on the `dokkr-hosted` branch. Internal
names (the agent, Docker labels, env names) still say `dokkr`.

## Run locally

Needs Node 22.23.4 (`.nvmrc`), pnpm 10, Bun ≥ 1.4.3 (for `pnpm typecheck`), Postgres and Docker (integration tests).

```sh
pnpm install
cp .env.example .env        # fill AUTH_SECRET and ENCRYPTION_KEYS (openssl rand -base64 32)
createdb dokkr
pnpm db:migrate
pnpm dev                    # http://localhost:3010
```

Sign-up is off. Make your account with `pnpm owner:set you@example.com "Name"`. Without `RESEND_API_KEY`,
emails (password reset) print to the dev server log.

## Scripts

| Script                                          | What                                                 |
| ----------------------------------------------- | ---------------------------------------------------- |
| `pnpm dev`                                      | Dev server on port 3010                              |
| `pnpm typecheck` / `lint` / `format`            | Checks (CI runs all three)                           |
| `pnpm test`                                     | Unit and service tests (Vitest)                      |
| `pnpm test:integration`                         | Docker-based tests (Postgres + MinIO backup/restore) |
| `pnpm db:generate` / `db:migrate` / `db:studio` | Drizzle migrations                                   |
| `pnpm auth:generate`                            | Regenerate the better-auth tables                    |
| `pnpm build` / `pnpm start`                     | Production build in `.output/`, then run it          |
| `pnpm agent:build`                              | Compile the on-server agent (`agent/dist/`)          |
