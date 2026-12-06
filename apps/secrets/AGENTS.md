# AGENTS.md

Rules the code does not show. The stack and structure follow Dokkr, Copydeck and Hibi: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login, workspaces and members come from `@soroi/auth` (TSC-312).

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass. Tests need the local Postgres (`pnpm db:local`, `pnpm db:migrate:test`). Ask before every commit.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes.
- UI code never imports from `server/`. Shared types live next to the feature (`rotation-types.ts`, `activity-types.ts`). Server functions for pages live in `features/session/functions.ts`.
- Page data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects.

## Security rules

- A hidden value leaves the server only through `secrets.reveal`, `secrets.exportCsv` or `shares.create`. Each one writes to the activity log. Do not add another path without a log entry. `e2e.vaults.migrationSource` opens a project's server-sealed secrets one last time when a member moves it to end-to-end encryption (logged as `vault.migrate_start`).
- End-to-end vaults (`project.keyVersion` not null, spec in `packages/secrets-crypto/SPEC.md`): the server stores only ciphertext from the client. Never add a server path that opens an item, a vault key or a keyset. Item history (`item_version`) is append-only.
- No MCP tool returns a secret value. Relayed answers from devices pass through `cleanFoundItems`, which keeps only names and ids.
- Agent requests for end-to-end vaults wait in memory (`relay-hub.ts`) for a device to answer. Run Secrets as one process, or move the hub to a shared bus first.
- A revoke on an end-to-end vault deletes the person's `vault_key_grant` rows and sets `rotateDue`. A client then makes a new vault key.
- Every procedure that reads secrets uses `projectProcedure`: it checks the workspace and an active grant. Admin status alone never reads secrets.
- Seal with `sealFields` (context `secret:<id>`). Never store a hidden value in a plain column.
- `project_access` rows are never deleted. A revoke sets `revokedAt`. The rotation list depends on this history.
- `activity` is append-only and has no foreign keys to projects, secrets or users.
- User ids have no foreign key to `auth.users`, so the access history outlives a deleted account.
- Changing the sealed format needs a new version prefix (`v2.`). `open()` must keep reading `v1.`, and `open-share.ts` must stay in step with it.
