# Claude rules for the Soroi monorepo

## Commits and pushes

- Push the branch you work on. Before you push, rebase on its remote branch. Never force-push.
- Commit only files that belong to your task. Never commit `.env` files or secrets.
- A push deploys nothing. A push to `main` builds the app images (`images` workflow). The `apps/*/.github` workflows do not run.

## Deploys

- Deploy one app at a time. All builds on a server share one builder with half of its memory. Parallel builds run out of memory.
- Before you change a build, check its peak memory locally. It must stay well under 2 GB.
- After the deploy, check the app's health URL.
- Never put a secret value in a tool call.

## Every app

Every Soroi app goes live with all three, without asking:

- Error reports (Soroi Monitor) and visitor statistics (Soroi Analytics): `startTelemetry` in `src/client.tsx`, `server-plugins/errors.ts`, `reportServerError` in the tRPC route, and a public key in `projectKeys` of `packages/suite/src/telemetry.ts`. An owner or admin makes the key at `deploy.soroi.dev/sdk-keys`, with the products Errors and Analytics.
- A landing page at `/` for signed-out people. Only Account has none.

## AI only through MCP

Soroi apps never call a model with an API key. No `@anthropic-ai/sdk` or other model SDK, no `ANTHROPIC_API_KEY`.

- AI work comes from the user's own agent over the apps' MCP tools. The user asks in Claude Code (or another client); the agent changes things in the app.
- Apps have no AI buttons. Where AI helps, show a prompt the user can copy into their agent.
- There is one Soroi MCP: `account.soroi.dev/mcp` (`claude mcp add --transport http --scope user soroi https://account.soroi.dev/mcp`). Account is its only OAuth server (`createOAuthServer` from `@soroi/auth`) and the only place where a person sets what agents may do: per agent off, read, or read and change for each app (Account, MCP, `/agents`). Each connection (one agent login) works in one workspace, picked on the consent page; the person changes its workspace and access later without connecting again. Agents connected before the pick reach every workspace, and their tools take a `workspace` argument.
- Apps have no MCP login, no MCP tokens and no "Connect AI" page. They link to Account's `/agents` page. An app serves its tools on its own `/mcp`, which accepts only Account's relay token (`relayClaimsFromRequest` from `@soroi/mcp`, signed with the shared `AUTH_SECRET`, or for Deploy and Mail with their own relay secret, 60 seconds, one app). Read access hides and refuses write tools. Account lists the tools as `<app>_<tool>`.
- A new app with tools: add its id to `MCP_APPS` in `packages/mcp/src/apps.ts`, serve `/mcp` with the relay token, and keep it stateless (Account sends `tools/list` and `tools/call` without `initialize`).
- Tokens for scripts, CLIs and git (Git `pgt_`, Translate `cdk_`, Deploy CI tokens) are not AI access and stay. They no longer work on `/mcp`.
