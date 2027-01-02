# Soroi Support

Customer questions in one team inbox: a chat widget for any site, e-mail in and out, and MCP tools for the user's own agent. Runs at support.soroi.dev.

## Local

```sh
cp .env.example .env   # set AUTH_SECRET to the suite's local secret
pnpm install
pnpm db:migrate
pnpm dev               # http://support.soroi.localhost:3220
```

Sign in through Soroi Account (account.soroi.localhost:3075) or `/auth/dev` with `DEV_LOGIN`. Settings shows the widget tag for a test page.

Tests need a database `soroi_support_test`: `createdb soroi_support_test && pnpm db:migrate:test && pnpm test`.

## Production

Image: `apps/support/Dockerfile` (context = repo root), release command `node .output/release.cjs`, health `/api/health`. Env: `BASE_URL`, `POSTGRES_URL` (role `soroi_support`), `AUTH_SECRET`, `SOROI_DOMAIN`, `SOROI_SEND_KEY` (full access, or `RESEND_API_KEY`), `EMAIL_FROM`, `INBOUND_EMAIL_DOMAIN`, `SOROI_SEND_WEBHOOK_SECRET` (or `RESEND_WEBHOOK_SECRET`).
