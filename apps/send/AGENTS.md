# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Send is our own Resend on Amazon SES (KAA-19): apps send e-mail over an API, and people see what happened to it. Phase 1 is e-mail. SMS is phase 2. It has no AI of its own: the user's agent reads the log over MCP. Do not add broadcasts, templates, audiences or received e-mail without a decision in KAA-19.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code imports only types from `server/`.
- Page data comes from route loaders and suspense queries. No data fetching in effects.

## Amazon SES

- Only `features/ses/server` knows AWS. `ses.ts` picks AWS when `APP_ENV=production`, else the local one, even when SES keys are set. Never make development or tests reach AWS.
- The local one sends to the mail catcher and makes SES events up (`made-up-event.ts`). The recipient's name picks the event.
- `POST /api/ses/events` is public. An event counts only after all checks: our topic, signature version 2, a certificate from `sns.<region>.amazonaws.com`, a good signature, an e-mail we sent, and a person that e-mail went to. A repeated event changes nothing.

## Who may send what

- All workspaces share one AWS account, and AWS pauses the account, not the workspace. So production sends only for `SEND_WORKSPACES`, and `pauseIfRisky` stops a workspace before AWS would act.
- SES verifies a domain per AWS account, so its answer never proves which workspace owns the domain. The `_soroi-send` TXT record does. Only one workspace holds a domain confirmed.
- The from address must be on exactly a confirmed domain. A subdomain needs its own.
- `sender.ts` checks domain, pause and suppression again right before SES: an e-mail can wait in the queue.
- An address that bounced for good or complained is never mailed again and cannot be removed. Only manual entries can.

## Data rules

- Tables live in the Postgres schema `send` of the shared `soroi` database. Migrations go to `drizzle.__send_migrations`.
- API keys: only the sha256 is stored. Nothing logs or returns the key after it is made. Revoking a key cancels its waiting e-mails.
- Bodies can hold password reset links. They are deleted after 30 days, MCP tools never return them, and attachments go once SES has the e-mail.
- `email.status` follows `EVENT_RANK`: a late "delivered" never hides a bounce or complaint.
- An e-mail goes out at least once. A restart in the middle can send it twice. With `send_once` it goes out at most once: after a cut-off attempt it fails instead (`failCutOff`). Newsletters use it.
- `POST /api/emails/cancel` cancels by idempotency key. It also uses the key up, so an e-mail that arrives later with that key never goes out.

## The API

Paths, bodies, answers and webhook payloads follow Resend's, so its SDK works with `RESEND_BASE_URL`. Check a change with the real `resend` package.
