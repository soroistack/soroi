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

- Every vault is end-to-end encrypted (spec in `packages/secrets-crypto/SPEC.md`). The server stores only ciphertext and public keys from clients. Never add a server path that opens an item, a vault key or a keyset, and never add a setting that turns this off.
- Item history (`item_version`) is append-only.
- A share link is sealed in the browser with a key that stays in the URL fragment (`open-share.ts`). The server only stores the box.
- Password imports (`features/import`, page `/import`) read the CSV in the browser and write with `saveItems`, the same path as a typed item. The id in the other app stays inside the sealed item (`imported`), so the server never learns it. Nothing of the file goes into a log, an error text or a URL. An item changed here after its import is never overwritten (KAA-134).
- No MCP tool returns a secret value. Relayed answers from devices pass through `cleanFoundItems`, which keeps only names and ids.
- Agent requests wait in memory (`relay-hub.ts`) for a device to answer. Run Secrets as one process, or move the hub to a shared bus first.
- A revoke deletes the person's `vault_key_grant` rows, ends their share links and sets `rotateDue`. A client then makes a new vault key.
- `userProcedure` refuses the token of a removed device, so every signed-in procedure does. Build new ones on it.
- `updateKeyset` needs a sign-in from the last 15 minutes. An API token counts as signed in when it was made, so a device connects again first.
- Admin status alone never gives a vault key. Admins manage access to vaults they cannot open, so team vault names stay plain.
- `project_access` rows are never deleted. A revoke sets `revokedAt`. The rotation list depends on this history.
- `activity` is append-only and has no foreign keys to projects, items or users.
- Error reports hold the text of clicked buttons and links. Put `data-private` on anything clickable that shows item data, such as a name.
- User ids have no foreign key to `auth.users`, so the access history outlives a deleted account.
- A change to a sealed format needs a new version prefix and test vectors in `packages/secrets-crypto`. The desktop app (Rust) and the phone app read the same formats.
