# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Split keeps shared expenses in groups: people, expenses split four ways (equal, exact, percent, shares), several payers, payments back, balances, a settle-up plan, an activity log, CSV out and MCP tools. The phone app lives in `apps/split-mobile`. Do not add currency conversion, receipts, recurring expenses or public share links without a decision in KAA-17.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`. Client types come from `features/entries/group-data.ts` (router outputs).
- Page data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects.
- `features/money` is pure and shared by the browser, the server and the MCP tools. Its tests are the contract for rounding.
- `apps/split-mobile` copies `features/money`, `features/entries/days.ts`, `use-expense-form.ts` and the router output types. Change the phone copies when you change these.

## Data rules

- Tables live in the Postgres schema `split` of the shared `soroi` database. Migrations go to `drizzle.__split_migrations`.
- A group belongs to a workspace. Every member reads and changes every group.
- A person is a name in one group. `userId` links a workspace member (one person per member per group); guests have none. "You" in the UI is the person linked to the viewer.
- Amounts are integers in the group currency's minor unit (`currencyDigits`). The currency changes only while a group has no entries.
- An entry is an expense or a payment. Each person in it has one `share` row: `paid` and `owed`. A balance is `sum(paid - owed)`; positive means the group owes them. Payments are entries with one payer and one exact share.
- Splits round with the largest remainder method (`divide`): the shares always add up to the amount, and leftover minor units go to the earliest people in the group.
- `share.weight` keeps the typed percent or share, so the form opens as saved.
- Deleting an entry sets `deletedAt` (Undo clears it). Deleted entries count nowhere. A person in a live entry cannot be removed; removing one purges their deleted entries.
- The group page polls every 10 seconds. The last save of an entry wins.
- Every change writes one `activity` row in the same transaction: who, when, a sentence without the actor, and one line per changed field for edits. An edit that changes nothing a person sees writes no row. Changes over MCP keep the agent's client name in `via`.
- Activity rows keep the text as it was. Renaming a person later does not change old rows. `entryId` has no foreign key, so history stays when an entry is purged; deleting a group deletes its log.

## Phone sign-in

- The phone app signs in with PKCE: `/mobile` shows the consent page, `POST /api/mobile/token` swaps the one-time code (2 minutes, in memory) and the verifier for an API token.
- The token has the prefix `sp_`, the scope `split` and is bound to one workspace. Other suite apps do not accept it.
- `appRedirect` allows only `soroisplit://connect` and Expo Go's `exp://…/--/connect`. Every other redirect becomes `soroisplit://connect`.
