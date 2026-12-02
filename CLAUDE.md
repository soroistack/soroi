# Claude rules for the Soroi monorepo

## Commits and pushes

You may commit and push to `origin` (GitHub `soroistack/soroi`) without asking first. This rule replaces "ask before every commit and push" for this repo. It covers the main checkout and every worktree in `.claude/worktrees/`.

- Push the branch you work on. Before you push, rebase on its remote branch. Never force-push.
- Commit only files that belong to your task. Never commit `.env` files or secrets.
- A push deploys nothing. The Soroi apps on Dokkr build from `main`, but deploy-on-push is off for every one. The `apps/*/.github` workflows do not run.

## Deploys

The soroi.dev apps run in production on Dokkr (server `dokkr-server`) and build from `main` of this repo. Dokkr itself still runs from the old repo `kaareloun/dokkr` until the owner switches it.

Ask the owner before each of these. Approval for one does not cover the next one.

- A Dokkr deploy, or any other Dokkr tool that changes production (`create_app`, `set_app_env`, domains, deletes).
- The prod switch steps (`pnpm identity:import`, `pnpm workspace:enable` on prod) and DNS changes.
- Publishing packages (npm, AUR, Homebrew, crates.io).
- SSH to a server.

When you deploy:

- Deploy one app at a time. All builds on a server share one builder with half of its memory (2 GB on `dokkr-server`). Parallel builds run out of memory.
- Before you change a build, check its peak memory locally. It must stay well under 2 GB.
- After the deploy, check the app's health URL and that Rehviekspress (on the other server) still answers.
- Never put a secret value in a tool call. The owner pastes secrets into Dokkr.

## AI only through MCP

Soroi apps never call a model with an API key. No `@anthropic-ai/sdk` or other model SDK, no `ANTHROPIC_API_KEY`.

- AI work comes from the user's own agent over the app's MCP tools. The user asks in Claude Code (or another client); the agent changes things in the app.
- Apps have no AI buttons. Where AI helps, show a prompt the user can copy into their agent.
- MCP clients connect with OAuth: the user adds only the URL and signs in with Soroi in the browser. No API tokens to copy. The target is one Soroi MCP at `account.soroi.dev/mcp` for every app (TSC-328), built on the OAuth server in `@soroi/auth`.
