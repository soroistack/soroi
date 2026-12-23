# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Split keeps shared expenses in groups: people, expenses split four ways (equal, exact, percent, shares), several payers, payments back, balances, a settle-up plan, payment details to settle with (KAA-55), an activity log, CSV out and MCP tools. The phone app lives in `apps/split-mobile`. Text pasted from an order or receipt fills the title, amount and note of a new expense (KAA-124, `features/entries/receipt-text.ts`, plain parsing). An expense stores no lines. An expense can have one receipt photo (KAA-49). Do not add currency conversion, recurring expenses or public links that show a group without an account, without a decision in KAA-17.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`. Client types come from `features/entries/group-data.ts` (router outputs).
- Page data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects.
- `features/money` is pure and shared by the browser, the server and the MCP tools. Its tests are the contract for rounding.
- Split is a web app and a phone app (`apps/split-mobile`), with the same features in both. There is no desktop app. A feature added to one goes into the other in the same change.
- `features/payments/pay-details.ts` (IBAN check, links, EPC QR text) and `qr.ts` are pure and shared like `features/money`.
- `apps/split-mobile` copies `features/money`, `features/payments/{pay-details,qr}.ts`, `features/entries/days.ts`, `photo-limits.ts`, `receipt-text.ts`, `entries-csv.ts`, `use-expense-form.ts`, `use-receipt.ts` and the router output types. Change the phone copies when you change these.

## Data rules

- Tables live in the Postgres schema `split` of the shared `soroi` database. Migrations go to `drizzle.__split_migrations`.
- Split ignores workspaces (KAA-17, 2026-12-07): friends share costs without sharing a workspace. A group belongs to the people linked in it (`inYourGroups`). Only they see and change it, whatever workspace is active. The header has no workspace switcher, and Split works for an account without a workspace.
- A person is a name in one group. `userId` links a Soroi account (one person per account per group); guests have none. "You" in the UI is the person linked to the viewer. Removing that person takes the group away from them. The maker of a group is always linked in it.
- A group links an account directly only when the actor knows it: the account shares a workspace or a group with them (`peopleKnownTo`). Anyone else is added by e-mail.
- A person added by e-mail: an account with that verified e-mail is linked at once. Anyone else gets an e-mail from Split itself (`RESEND_API_KEY`, `platform/email.ts`) with a link to Account's `/signup?email=…&next=<group page>`, and `person.email` holds the e-mail until they sign in. No workspace invite is made. Without e-mail set up, the person is added and no e-mail goes out; "Send again" sends it later.
- An invite link (`features/invites/server/links.ts`, page `/join/<token>`) lets one friend take over one guest: the friend signs in, presses Join and becomes that person. It works once, for 7 days, and only while its maker is in the group. `invite_link` keeps the token's hash. The page shows the group's name, the inviter and the guest's name before sign-in, never an amount.
- `claimInvites` runs on `groups.list` and `entries.group`: a viewer with a verified e-mail is linked to the waiting people with that e-mail, in every group.
- Amounts are integers in the group currency's minor unit (`currencyDigits`). The currency changes only while a group has no entries.
- An entry is an expense or a payment. Each person in it has one `share` row: `paid` and `owed`. A balance is `sum(paid - owed)`; positive means the group owes them. Payments are entries with one payer and one exact share.
- Splits round with the largest remainder method (`divide`): the shares always add up to the amount, and leftover minor units go to the earliest people in the group.
- The receipt photo of an entry is one `receipt` row, saved in the same transaction as the entry: `entries.save` takes it as a data URI (`null` removes it, no value keeps it, 8 MB at most, `photo-limits.ts`), `entries.group` sends only `receiptId`, and `entries.receipt` returns the photo as a data URI. The server names the image type from its bytes. Sync pushes and MCP tools carry no photos.
- `share.weight` keeps the typed percent or share, so the form opens as saved.
- Deleting an entry sets `deletedAt` (Undo clears it). Deleted entries count nowhere. A person in a live entry cannot be removed; removing one purges their deleted entries.
- The group page polls every 10 seconds. An entry edit names its starting revision; see Sync.
- The web dialogs and the phone forms save a new entry with an id they made (`id`). The same id again edits that entry, so a save sent again after a lost answer makes no second one.
- Every change writes one `activity` row in the same transaction: who, when, a sentence without the actor, and one line per changed field for edits. An edit that changes nothing a person sees writes no row. Changes over MCP keep the agent's client name in `via`.
- Activity rows keep the text as it was. Renaming a person later does not change old rows. `entryId` has no foreign key, so history stays when an entry is purged; deleting a group deletes its log.

## Payment details (KAA-55)

- A payment method belongs to an account, not a group: an IBAN with the holder's name, or a Revolut, PayPal.me or Wise name. One is the default. The server checks the IBAN (country length and mod-97) on every save.
- Only people linked in a shared group see them. `entries.group` sends `payTo` with IBANs masked; the full details come only from `payments.details` for one person in one group, for the pay screen.
- `group_method` lets a person show only one method in one group. Without a row the group sees all methods, the default first.
- Every change writes a `payment_log` row and e-mails the owner, so a stolen session cannot quietly redirect payments. Agents get no MCP tools for payment details.
- "Request details" e-mails a linked person without methods, at most once a day per asker and group.
- A payment's receiver confirms it (`entry.confirmedAt`). An edit to its amount or people clears it. The "Did the money arrive?" list shows only payments of the last 14 days, so payments from before KAA-55 stay quiet.
- Deep links: only PayPal.me takes the amount in the link. The EPC QR code is for EUR groups only.

## Phone sign-in

- The phone app signs in with PKCE: `/mobile` shows the consent page, `POST /api/connect/token` swaps the one-time code (2 minutes, in memory) and the verifier for an API token.
- The token has the prefix `sp_` and the scope `split`. @soroi/auth binds it to the active workspace, so `/mobile` still needs one; Split reads only the person. Other suite apps do not accept it. The token is named "Soroi Split phone".
- `appRedirect` allows only `soroisplit://connect` and Expo Go's `exp://…/--/connect`. Every other redirect becomes `soroisplit://connect`.

## Sync

The web app holds all data. An app with an offline copy syncs it with `sync.pull` and `sync.push` (tRPC, with the `sp_` token as `Authorization: Bearer`). Nothing calls it now: the desktop app is gone and the phone app is online only. It stays for an offline phone app.

- `group`, `person` and `entry` have `xid`: the transaction that wrote the row last (insert default, `split.stamp_xid` trigger on update). Delete triggers write `split.removed` with the row's group. People and entries removed with their group get no row there.
- `sync.pull({ cursor })` returns the rows with `xid` from the cursor on, in one repeatable-read transaction. The next cursor is the oldest transaction still open, so a row can come twice but never gets lost. No cursor, a broken one or one of another person gives `full: true` with every group, person and live entry: the app replaces its copy.
- The pull covers only the person's groups. `groupIds` lists all of them: the app drops a group missing from it (deleted, or the person was removed), and pulls again without a cursor when it lacks one (the person was just added).
- The pull also brings `activity`: on a first pull the newest 50 rows per group, later every new row (`activity.xid`, insert-only).
- `sync.push({ clientId, mutations })` applies queued writes in order, each in its own transaction. `split.pushed` keeps every result by person, `clientId` and write id for 30 days, so a resent write returns the same result and changes nothing.
- New groups, people and entries in a push carry an id the app made. `entry.save` makes the entry when the id is new, else edits it. An id in `split.removed` is refused.
- Conflicts: an entry edit, delete or restore may name `baseRevision`. When `entry.revision` moved on and the last change came from another device (`entry.clientId`), the write is refused as `conflict` with who changed it. Without `baseRevision` the last save wins. Groups and people have no check: the last save wins.
- The web dialogs send the revision they opened with. After a conflict, the next Save keeps the user's version.
- A refused write (`conflict` or `rejected`) does not stop the rest of the push. The app shows the message and drops the write.
- Deleting a deleted entry or restoring a live one changes nothing and is not an error.
