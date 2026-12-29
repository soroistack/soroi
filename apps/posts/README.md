# Soroi Posts

Social posts and ads for teams where marketing and developers work together. Your own AI agent makes designs and copy over MCP. You pick, change them by hand and export every size for Instagram, Facebook and Google Ads in one zip. Linear: TSC-330.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login. `AUTH_SECRET` must be the same as Account's.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "posts" schema
pnpm db:migrate:test
pnpm seed              # 5 example posts, one design language and its post types in Acme
pnpm dev               # http://posts.soroi.localhost:3120
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026` (from the account seed).

## AI

Soroi Posts calls no model and has no AI buttons. Agents connect to the Soroi MCP in Account, not to Posts: `claude mcp add --transport http --scope user soroi https://account.soroi.dev/mcp`. The person sets the access per workspace and app on Account's AI agents page (`/agents`); read access hides the write tools. Then ask your agent; each post page shows prompts to copy. The agent creates posts, adds and changes designs and copies, and keeps brands in design languages. Open pages show its work within a few seconds.

## What it does

- A post has a brief, rounds of designs and a list of copies. Any copy shows on any design.
- Every design is an open canvas of text, boxes and circles. Nothing is a fixed layout.
- The editor (Edit on a design) snaps elements to page edges, centers, other elements and equal gaps. It shows the gap to each neighbor: click a number to set it. Several selected elements line up or get equal gaps.
- You design in one main size. The other sizes are laid out automatically until you move something in them.
- Start a design: a blank canvas or one of the brand's post types (designs saved as starting points), no AI needed.
- Design languages hold a brand's colors, fonts, corners, footer, voice, rules and post types. A post picks one and every design renders in it.
- Sizes and export renders the picked design and copy in 10 sizes as PNG files or a zip, with UTM links per channel.
- Settings holds your brands. Each one has its own accounts and its own brief: what it sells, what to look for and how it writes.
- Social shows threads worth an answer with a draft for each, and everything that was posted, with the brand and the account.
- The Posts desktop app (`apps/soroi-posts` in soroi-desktop) does the work on your computer, with your Claude and your Rove browser. Enter fills in the page, a second Enter posts it. Each brand has its own Rove window, where you sign in once. Before it reads or posts, the app checks that the brand's account is signed in there, so nothing goes out from your personal one.

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
