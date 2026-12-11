# Soroi Design

Quick HTML prototypes, made by your AI agent. A prototype is a brief, like "a new hero for the bakery site", with several options. Each option is one complete HTML file.

- **Agent first**: the agent makes and changes options over the Soroi MCP (`create_prototype`, `add_options`, `update_option`). Design never calls a model. Where a prompt helps, the page offers one to copy.
- **Compare**: all options of a prototype side by side, live while the agent works.
- **Tweak**: fix the small things by hand. Select an element, drag it among its neighbours, drag padding, margin and gaps, change alignment, text size and width, edit text in place, delete. Undo and autosave. No adding boxes: new things come from the agent.
- **Share**: a view link (no account needed, copy or download the HTML, "copy for any AI") and an edit link (a signed-in friend tweaks, and their own agent can prompt it). Turning a link off removes the people it brought in.
- **Preview** at desktop, laptop, tablet and phone widths. Preview runs the page's scripts; tweak mode does not.

## Run locally

```sh
pnpm install
cp .env.example .env          # AUTH_SECRET the same as Soroi Account's
pnpm db:migrate && pnpm db:migrate:test
pnpm seed                     # a bakery hero with four options in Acme, after `pnpm seed` in apps/account
pnpm dev                      # http://design.soroi.localhost:3095
```

## Connect an AI agent

Agents connect to the Soroi MCP in Account, not to Design. For Claude Code:

```sh
claude mcp add --transport http --scope user soroi https://account.soroi.dev/mcp
```

The person sets the access per workspace and app on Account's AI agents page (`/agents`). Account forwards each call to Design's `/mcp` with a short relay token. Design accepts nothing else there.

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
