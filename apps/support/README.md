# Soroi Support

Customer questions in one team inbox: a chat widget for any site, e-mail in and out, Messenger, Instagram and WhatsApp, and MCP tools for the user's own agent. Runs at support.soroi.dev.

## Local

```sh
cp .env.example .env   # set AUTH_SECRET to the suite's local secret
pnpm install
pnpm db:migrate
pnpm dev               # http://support.soroi.localhost:3220
```

Sign in through Soroi Account (account.soroi.localhost:3075) or `/auth/dev` with `DEV_LOGIN`. Settings shows the widget tag for a test page.

Channels work locally against a fake Meta: set the `META_*` values and `CHANNEL_TOKEN_KEY` from `.env.example`, run `pnpm fake-meta` next to `pnpm dev`, connect the accounts in Settings and write as a customer on the fake's page. `pnpm seed:channels` fills the seeded inbox with such chats.

Tests need a database `soroi_support_test`: `createdb soroi_support_test && pnpm db:migrate:test && pnpm test`.

## Production

Image: `apps/support/Dockerfile` (context = repo root), release command `node .output/release.cjs`, health `/api/health`. Env: `BASE_URL`, `POSTGRES_URL` (role `soroi_support`), `AUTH_SECRET`, `SOROI_DOMAIN`, `RESEND_API_KEY`, `EMAIL_FROM`, `INBOUND_EMAIL_DOMAIN`, `RESEND_WEBHOOK_SECRET`. For the channels: `META_APP_ID`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, `META_LOGIN_CONFIG_ID`, `META_WHATSAPP_CONFIG_ID`, `CHANNEL_TOKEN_KEY`, and `META_HUMAN_AGENT=true` after Meta approves it. Without them the channels are off.
