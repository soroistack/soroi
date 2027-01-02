# Soroi Ads

Google Ads and Meta campaigns on one calm page: spend, results, a month budget per platform, and changes that an agent proposes and a person approves. Issues: KAA-85 (web), KAA-87 (phone).

Google Ads accounts are real and read-only. Meta is not connected yet. `pnpm seed` makes demo accounts on a mock platform with made-up traffic. See "Platforms" in AGENTS.md.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "ads" schema
pnpm db:migrate:test
pnpm seed              # Google and Meta demo accounts in Acme, with history and 2 proposals
pnpm dev               # http://campaigns.soroi.localhost:3215
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026` (from the account seed).

## What it does

- Campaigns: this month against the budget, the changes waiting for approval, and one table of every campaign for today, 7 days, 30 days or this month.
- A campaign: change the daily budget or pause it, with the month's forecast before you save. Spend per day, its ads, and its history.
- New ad from Posts: pick a Soroi Posts post and a copy. The link gets UTM tags.
- Changes: every change, who made it, and what it replaced. An agent's change waits until someone approves it.
- Accounts: sign in with Google and pick the ad accounts to read.
- Settings: the month budget per platform, and prompts for your agent.
- Agents read and propose over MCP (`get_month`, `list_campaigns`, `get_campaign`, `list_changes`, `list_posts`, `propose_budget`, `propose_status`, `propose_ad`).

## Google Ads access

| Variable                                   | Value                                                                                                                                                                                   |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From the Google project below. Without them nobody can connect Google Ads.                                                                                                              |
| `ADS_ENCRYPTION_KEYS`                      | `openssl rand -base64 32`. Seals the Google sign-ins. In production neither the release command nor the sign-in works without it. After a lost key, everyone connects Google Ads again. |
| `GOOGLE_FAKE_URL`                          | Tests only. The address of `features/google/testing/fake-google.ts`.                                                                                                                    |

One Google Cloud project holds the API access and the OAuth client:

- https://console.cloud.google.com/apis/library/googleads.googleapis.com : Enable, then ask for Explorer access. Without it Google lets the project read test accounts only. No developer token is needed.
- https://console.cloud.google.com/auth/scopes : add `openid`, `userinfo.email` and `https://www.googleapis.com/auth/adwords`.
- https://console.cloud.google.com/auth/audience : in Testing, only the listed test users can sign in, and each sign-in ends after 7 days.
- https://console.cloud.google.com/auth/clients : a Web application with the redirect URIs `http://localhost:3215/api/google/callback` and `https://campaigns.soroi.dev/api/google/callback`. Google takes plain http only for localhost, so the local callback goes on from there to `campaigns.soroi.localhost`.

Explorer access allows 2,880 requests a day on real accounts.
