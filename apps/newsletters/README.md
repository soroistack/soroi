# Soroi Newsletters

Newsletters for marketing teams: the person's own agent designs the mail over MCP, people change its words in the app, and then send a test, send now or send later. Contacts have consent and tags and come in from CSV. Sends through Soroi Send. Runs at newsletters.soroi.dev.

## Local

Start Soroi Send first (`apps/send`), with a mail catcher, the same `AUTH_SECRET` and a confirmed domain in your workspace (its seed makes one). In development nothing leaves your machine.

```sh
cp .env.example .env   # set AUTH_SECRET to the suite's local secret
pnpm install
pnpm db:migrate
SEED_WORKSPACE="My workspace" pnpm seed
pnpm dev               # http://newsletters.soroi.localhost:3295
```

Saving the sender in Settings connects the app to Send. The seed does the same, so Send must be running.

Tests need a database `soroi_newsletters_test`: `createdb soroi_newsletters_test && pnpm db:migrate:test && pnpm test`. One of them kills the sending process four times in the middle of a newsletter and checks that nobody gets a mail twice.

## Limits

Send takes 200 e-mails a minute and 5,000 a day from one key. A bigger newsletter waits and goes on by itself, so 20,000 people take four days.

## Production

Image: `apps/newsletters/Dockerfile` (context = repo root), release command `node .output/release.cjs`, health `/api/health`. Release Account and Send first.

| Env                                       | Value                                                |
| ----------------------------------------- | ---------------------------------------------------- |
| `BASE_URL`, `SOROI_DOMAIN`, `AUTH_SECRET` | As in the other apps                                 |
| `POSTGRES_URL`                            | Account's database with the role `soroi_newsletters` |
| `SEND_API_URL`                            | `https://send.soroi.dev/api`, which is the default   |
