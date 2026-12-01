# Soroi Marketing

Social posts and ads for teams where marketing and developers work together. Describe what you promote. The AI makes four designs and four copies. Pick the best, ask for variants, then export every size for Instagram, Facebook and Google Ads in one zip. Linear: TSC-330.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login. `AUTH_SECRET` must be the same as Account's.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "marketing" schema
pnpm db:migrate:test
pnpm seed              # 2 demo posts in Acme, "Spring sale" is ready to export
pnpm dev               # http://marketing.soroi.localhost:3120
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026` (from the account seed).

Set `ANTHROPIC_API_KEY` to make designs and copy with Claude (`claude-opus-5-5` by default, `ANTHROPIC_MODEL` changes it). Without a key a demo generator picks from curated palettes and copy templates, so the whole flow works offline.

## What it does

- A post has a brief, rounds of designs and a list of copies. Any copy shows on any design.
- "Make variants" sends the picked design and an instruction ("darker", "serif font") to the AI. It answers with a new round of 3.
- Sizes and export renders the picked design and copy in 10 sizes and downloads PNG files or a zip. The page also lists the link with UTM tags per channel.
- Connect AI makes a token for the MCP server at `/mcp`. An agent can create posts with its own designs and copies, add rounds and pick.
