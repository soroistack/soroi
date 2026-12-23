# Soroi Campaigns

Newsletters for marketing teams: contacts with consent and tags, CSV import, a simple e-mail editor with a phone and desktop preview, test mails, send now or later, and results. Sends through Soroi Send. Runs at campaigns.soroi.dev.

## Local

Start Soroi Send first (`apps/send`), with a mail catcher. In development nothing leaves your machine.

```sh
cp .env.example .env   # set AUTH_SECRET to the suite's local secret
pnpm install
pnpm db:migrate
SEED_WORKSPACE="My workspace" pnpm seed
pnpm dev               # http://campaigns.soroi.localhost:3265
```

Connect it in Settings with a full-access key of Send and a webhook for the events delivered, bounced, complained, suppressed and failed. The seed does it for you with `SEED_SEND_KEY` and `SEED_SEND_SECRET`, which Send's seed prints. Start Send's seed with `SEED_WEBHOOK_URL=http://campaigns.soroi.localhost:3265/api/send/events/<workspace id>`.

Tests need a database `soroi_campaigns_test`: `createdb soroi_campaigns_test && pnpm db:migrate:test && pnpm test`. One of them kills the sending process four times in the middle of a campaign and checks that nobody gets a mail twice.

## Limits

Send takes 200 e-mails a minute and 5,000 a day from one key. A bigger campaign waits and goes on by itself, so 20,000 people take four days.

## Production

Image: `apps/campaigns/Dockerfile` (context = repo root), release command `node .output/release.cjs`, health `/api/health`. Release Account and Send first.

| Env                                       | Value                                              |
| ----------------------------------------- | -------------------------------------------------- |
| `BASE_URL`, `SOROI_DOMAIN`, `AUTH_SECRET` | As in the other apps                               |
| `POSTGRES_URL`                            | Account's database with the role `soroi_campaigns` |
| `SEND_API_URL`                            | `https://send.soroi.dev/api`, which is the default |
