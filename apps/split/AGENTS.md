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
- Split is a web app and a phone app (`apps/split-mobile`), with the same features in both. There is no desktop app. A feature added to one goes into the other in the same change.
- `apps/split-mobile` copies `features/money`, `features/entries/days.ts`, `entries-csv.ts`, `use-expense-form.ts` and the router output types. Change the phone copies when you change these.

## Data rules

- Tables live in the Postgres schema `split` of the shared `soroi` database. Migrations go to `drizzle.__split_migrations`.
- A group belongs to a workspace. Every member reads and changes every group.
- A person is a name in one group. `userId` links a workspace member (one person per member per group); guests have none. "You" in the UI is the person linked to the viewer.
- A person added by e-mail: a workspace member with that e-mail is linked at once. Anyone else gets a workspace invite (role member) through `auth.invites.send`, sent by Split itself (`RESEND_API_KEY`), and `person.email` holds the e-mail until they join. The invite links to Account's `/invite?next=<group page>`. Only workspace owners and admins can invite. Without e-mail set up, the person is added and no invite goes out; "Send again" sends it later.
- `claimInvites` runs on `groups.list` and `entries.group`: a viewer with a verified e-mail is linked to the waiting people with that e-mail. Removing the last waiting person with an e-mail deletes the workspace invite.
- Amounts are integers in the group currency's minor unit (`currencyDigits`). The currency changes only while a group has no entries.
- An entry is an expense or a payment. Each person in it has one `share` row: `paid` and `owed`. A balance is `sum(paid - owed)`; positive means the group owes them. Payments are entries with one payer and one exact share.
- Splits round with the largest remainder method (`divide`): the shares always add up to the amount, and leftover minor units go to the earliest people in the group.
- `share.weight` keeps the typed percent or share, so the form opens as saved.
- Deleting an entry sets `deletedAt` (Undo clears it). Deleted entries count nowhere. A person in a live entry cannot be removed; removing one purges their deleted entries.
- The group page polls every 10 seconds. An entry edit names its starting revision; see Sync.
- Every change writes one `activity` row in the same transaction: who, when, a sentence without the actor, and one line per changed field for edits. An edit that changes nothing a person sees writes no row. Changes over MCP keep the agent's client name in `via`.
- Activity rows keep the text as it was. Renaming a person later does not change old rows. `entryId` has no foreign key, so history stays when an entry is purged; deleting a group deletes its log.

## Phone sign-in

- The phone app signs in with PKCE: `/mobile` shows the consent page, `POST /api/connect/token` swaps the one-time code (2 minutes, in memory) and the verifier for an API token.
- The token has the prefix `sp_`, the scope `split` and is bound to one workspace. Other suite apps do not accept it. The token is named "Soroi Split phone".
- `appRedirect` allows only `soroisplit://connect` and Expo Go's `exp://…/--/connect`. Every other redirect becomes `soroisplit://connect`.

## Sync

The web app holds all data. An app with an offline copy syncs it with `sync.pull` and `sync.push` (tRPC, with the `sp_` token as `Authorization: Bearer`). Nothing calls it now: the desktop app is gone and the phone app is online only. It stays for an offline phone app.

- `group`, `person` and `entry` have `xid`: the transaction that wrote the row last (insert default, `split.stamp_xid` trigger on update). Delete triggers write `split.removed`. People and entries removed with their group get no row there.
- `sync.pull({ cursor })` returns the rows with `xid` from the cursor on, in one repeatable-read transaction. The next cursor is the oldest transaction still open, so a row can come twice but never gets lost. No cursor, a broken one or one of another workspace gives `full: true` with every group, person and live entry: the app replaces its copy.
- The pull also brings `activity`: on a first pull the newest 50 rows per group, later every new row (`activity.xid`, insert-only).
- `sync.push({ clientId, mutations })` applies queued writes in order, each in its own transaction. `split.pushed` keeps every result by workspace, `clientId` and write id for 30 days, so a resent write returns the same result and changes nothing.
- New groups, people and entries in a push carry an id the app made. `entry.save` makes the entry when the id is new, else edits it. An id in `split.removed` is refused.
- Conflicts: an entry edit, delete or restore may name `baseRevision`. When `entry.revision` moved on and the last change came from another device (`entry.clientId`), the write is refused as `conflict` with who changed it. Without `baseRevision` the last save wins. Groups and people have no check: the last save wins.
- The web dialogs send the revision they opened with. After a conflict, the next Save keeps the user's version.
- A refused write (`conflict` or `rejected`) does not stop the rest of the push. The app shows the message and drops the write.
- Deleting a deleted entry or restoring a live one changes nothing and is not an error.
