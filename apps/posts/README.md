# Soroi Posts

Social posts and ads for teams where marketing and developers work together. Your own AI agent makes designs and copy over MCP. You pick, change them by hand and export every size for Instagram, Facebook and Google Ads in one zip. Linear: TSC-330.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login. `AUTH_SECRET` must be the same as Account's.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "posts" schema
pnpm db:migrate:test
pnpm seed              # 6 example posts and one design language in Acme
pnpm dev               # http://posts.soroi.localhost:3120
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026` (from the account seed).

## AI

Soroi Posts calls no model and has no AI buttons. Make a token under Connect AI and add the MCP server to Claude Code (or any MCP client). Then ask your agent; each post page shows prompts to copy. The agent creates posts, adds and changes designs and copies, and keeps brands in design languages. Open pages show its work within a few seconds.

## What it does

- A post has a brief, rounds of designs and a list of copies. Any copy shows on any design.
- The editor (Edit on a design) moves, resizes and hides blocks by drag, arrow keys or the panel. Edits apply to all sizes or to one size only. Text edits change the copy.
- Start by hand: a layout template opens in the editor, no AI needed.
- Design languages hold a brand's colors, fonts, corners, footer, voice and rules. A post picks one and every design renders in it.
- Sizes and export renders the picked design and copy in 10 sizes as PNG files or a zip, with UTM links per channel.
