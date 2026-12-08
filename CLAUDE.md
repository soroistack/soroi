# Claude rules for the Soroi monorepo

## Commits and pushes

You may commit and push to `origin` (GitHub `soroistack/soroi`) without asking first. This rule replaces "ask before every commit and push" for this repo. It covers the main checkout and every worktree in `.claude/worktrees/`.

- Push the branch you work on. Before you push, rebase on its remote branch. Never force-push.
- Commit only files that belong to your task. Never commit `.env` files or secrets.
- A push deploys nothing. A push to `main` builds the app images (`images` workflow), but deploy-on-push is off for every Dokkr app. The `apps/*/.github` workflows do not run.

## Deploys

The soroi.dev apps run in production on Dokkr (server `dokkr-server`) and build from `main` of this repo. Soroi Deploy itself runs from this repo (`apps/deploy`) at deploy.soroi.dev. Release it with the `deploy-release` workflow (`release` on).

You may release without asking first. A release is: push the finished work to `main`, wait for the `images` workflow, then `deploy_app` each changed Soroi app on Dokkr. This covers every Soroi app (the soroi.dev apps, `soroi-site`, `soroi-desktop`, `auth`).

Ask the owner before each of these. Approval for one does not cover the next one.

- Dokkr changes other than a deploy or rollback of a Soroi app: `create_app`, `set_app_env`, domains, databases, deletes, servers.
- The prod switch steps (`pnpm identity:import`, `pnpm workspace:enable` on prod) and DNS changes.
- Publishing npm packages (`@soroi/auth` needs the owner's OTP anyway).
- SSH to a server.

When you deploy:

- Deploy one app at a time. All builds on a server share one builder with half of its memory (2 GB on `dokkr-server`). Parallel builds run out of memory.
- Before you change a build, check its peak memory locally. It must stay well under 2 GB.
- After the deploy, check the app's health URL and that Rehviekspress (on the other server) still answers.
- Never put a secret value in a tool call. The owner pastes secrets into Dokkr.

## AI only through MCP

Soroi apps never call a model with an API key. No `@anthropic-ai/sdk` or other model SDK, no `ANTHROPIC_API_KEY`.

- AI work comes from the user's own agent over the apps' MCP tools. The user asks in Claude Code (or another client); the agent changes things in the app.
- Apps have no AI buttons. Where AI helps, show a prompt the user can copy into their agent.
- There is one Soroi MCP: `account.soroi.dev/mcp` (`claude mcp add --transport http --scope user soroi https://account.soroi.dev/mcp`). Account is its only OAuth server (`createOAuthServer` from `@soroi/auth`) and the only place where a person sets what agents may do: per agent off, read, or read and change for each app (Account, MCP, `/agents`). Each connection (one agent login) works in one workspace, picked on the consent page; the person changes its workspace and access later without connecting again. Agents connected before the pick reach every workspace, and their tools take a `workspace` argument.
- Apps have no MCP login, no MCP tokens and no "Connect AI" page. They link to Account's `/agents` page. An app serves its tools on its own `/mcp`, which accepts only Account's relay token (`relayClaimsFromRequest` from `@soroi/mcp`, signed with the shared `AUTH_SECRET`, 60 seconds, one app). Read access hides and refuses write tools. Account lists the tools as `<app>_<tool>`.
- A new app with tools: add its id to `MCP_APPS` in `packages/mcp/src/apps.ts`, serve `/mcp` with the relay token, and keep it stateless (Account sends `tools/list` and `tools/call` without `initialize`).
- Tokens for scripts, CLIs and git (Git `pgt_`, Translate `cdk_`, Deploy CI tokens) are not AI access and stay. They no longer work on `/mcp`.
