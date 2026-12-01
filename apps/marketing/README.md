# Soroi Marketing

Social posts and ads for teams where marketing and developers work together. Describe what you promote. Your own AI agent makes four designs and four copies over MCP. Pick the best, ask for variants, then export every size for Instagram, Facebook and Google Ads in one zip. Linear: TSC-330.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login. `AUTH_SECRET` must be the same as Account's.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "marketing" schema
pnpm db:migrate:test
pnpm seed              # 2 demo posts in Acme: "Spring sale" is ready to export, "Hiring" waits for the AI
pnpm dev               # http://marketing.soroi.localhost:3120
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026` (from the account seed).

Marketing calls no model and needs no API key. Make a token under Connect AI, add the MCP server to Claude Code (or any MCP client) and tell it: "Do the open requests in Soroi Marketing."

## What it does

- A post has a brief, rounds of designs and a list of copies. Any copy shows on any design.
- "Create post", "Ask for variants" and "Ask for 3 more" record a request on the post. The page shows "Waiting for your AI" and polls.
- The agent reads requests with `list_requests` and answers with `add_designs` / `add_copies`, which closes the request. A new request replaces the open one.
- Sizes and export renders the picked design and copy in 10 sizes and downloads PNG files or a zip. The page also lists the link with UTM tags per channel.
- Connect AI makes a token for the MCP server at `/mcp`. An agent can also create posts with its first round, add rounds and pick.
