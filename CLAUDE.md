# Claude rules for the Soroi monorepo

## Commits and pushes

You may commit and push to `origin` (GitHub `soroistack/soroi`) without asking first. This rule replaces "ask before every commit and push" for this repo. It covers the main checkout and every worktree in `.claude/worktrees/`.

- Push the branch you work on. Before you push, rebase on its remote branch. Never force-push.
- Commit only files that belong to your task. Never commit `.env` files or secrets.
- A push deploys nothing. No Dokkr app builds from this repo, and the `apps/*/.github` workflows do not run.

## No deploys

Do not deploy. Production stays on the old repos until the owner switches it.

- Do not call Dokkr `deploy_app`, `create_app`, `set_app_env` or any other Dokkr tool that changes production.
- Do not connect a Dokkr app or a CI deploy to this repo.
- Do not run the prod switch steps (`pnpm identity:import`, `pnpm workspace:enable` on prod, DNS changes).
- Do not publish packages (npm, AUR, Homebrew, crates.io).

Ask the owner before any deploy or publish.

## AI only through MCP

Soroi apps never call a model with an API key. No `@anthropic-ai/sdk` or other model SDK, no `ANTHROPIC_API_KEY`.

- AI work comes from the user's own agent over the app's MCP tools. The user asks in Claude Code (or another client); the agent changes things in the app.
- Apps have no AI buttons. Where AI helps, show a prompt the user can copy into their agent.
- MCP clients connect with OAuth: the user adds only the URL and signs in with Soroi in the browser. No API tokens to copy. The target is one Soroi MCP at `account.soroi.dev/mcp` for every app (TSC-328), built on the OAuth server in `@soroi/auth`.
