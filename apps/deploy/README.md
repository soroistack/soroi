# Orbit

Mission control for your cloud on Hetzner: servers, volumes, networks, firewalls, IPs, load balancers, DNS, Storage Boxes and managed Postgres in one console. Orbit is also a remote MCP server for AI agents. Production: https://orbit.kaarel.dev

Rules for contributors and AI agents: [AGENTS.md](./AGENTS.md). Visual design: [DESIGN.md](./DESIGN.md).

## Run locally

Needs Node 22.23.4 (`.nvmrc`), pnpm 10, Bun ≥ 1.4.3 (for `pnpm typecheck`), Postgres and Docker (integration tests).

```sh
pnpm install
cp .env.example .env        # fill AUTH_SECRET and ENCRYPTION_KEYS (openssl rand -base64 32)
createdb orbit
pnpm db:migrate
pnpm dev                    # http://localhost:3010
```

Without `RESEND_API_KEY`, emails (sign-up verification, password reset) print to the dev server log.

Production: [docs/deploy.md](./docs/deploy.md) (first launch, secrets, outside services, deploy and rollback).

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
