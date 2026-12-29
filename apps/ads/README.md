# Soroi Ads

Google Ads and Meta campaigns on one calm page: spend, results, a month budget per platform, and changes that an agent proposes and a person approves. Issues: KAA-85 (web), KAA-87 (phone).

Google and Meta API access is not set up yet, so every account is a demo account on a mock platform with made-up traffic. See "Mock platform" in AGENTS.md.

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
- Social: threads your agent found, with reply drafts you edit and approve. Your agent posts them through Rove. Every run shows its steps.
- Settings: connect ad accounts, the month budget per platform, and prompts for your agent.
- Agents read and propose over MCP (`get_month`, `list_campaigns`, `get_campaign`, `list_changes`, `list_posts`, `propose_budget`, `propose_status`, `propose_ad`).
