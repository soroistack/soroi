# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

This app sends newsletters to contacts (KAA-141). The person's agent designs every mail over MCP. In the app people only change the words, the subject and the preview line, then send. Do not add design settings (colours, fonts, blocks) to the app. It has no AI of its own. Do not add opens, clicks, A/B tests or automations without a decision in KAA-141.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code imports only types from `server/`.
- Page data comes from route loaders and suspense queries. No data fetching in effects.

## The mail

- A newsletter is the agent's whole HTML. `prepareMail` checks it and answers with every problem at once, so the agent can fix them in one go. The rules for the agent are in `design-guide.ts`. Change both together.
- `prepareMail` marks each text with `data-text`. A save from the app names marks and their new words, never HTML of the whole mail. The marks are taken out before a mail is sent or shown to the agent.
- `{{postal_address}}` and `{{unsubscribe_url}}` must stay in every mail. A save that drops one is refused.
- Every save names the `revision` it started from. An older one is refused, for the person and for the agent, so nobody overwrites the other.
- The mail is shown in a sandboxed iframe without scripts. Never put its HTML into the page itself.
- No MCP tool sends, schedules or changes contacts. Sending is always a click of a person.

## Who gets mail

- Only contacts with a consent date. An import without one saves people, but they get nothing.
- `block` holds everybody who unsubscribed, bounced for good or reported spam. It is apart from the contacts, so a delete or a new import brings nobody back. Nothing in the app removes a block.
- `blockAddress` is the only way in. It also stops all mail to that address that has not left yet, in every newsletter (`stopMail`).
- `startDue` locks `block` while it writes the recipients. Without the lock a person who leaves in that moment still gets the mail.

## Nobody gets a mail twice

- All mail goes through the API of Soroi Send (`SEND_API_URL`), one call per person. The id of the `recipient` row is the idempotency key, so asking again returns the first mail. Never change that id, and never add a second key.
- A row is `posting` before the call and `accepted` after it. After a crash the row is asked again with the same key.
- Send forgets keys after 24 hours. A row older than `KEY_HOURS` fails instead: a missing mail is better than two.
- `sending.test.ts` kills a real worker process in the middle of a send. Keep it passing without longer waits or retries.

## Unsubscribe

- `/u/<recipient id>` is public and needs no login and no JavaScript. GET only shows a page, because mail scanners open every link. The button and the one-click header of mail apps POST.
- The one-click POST answers 200 without a redirect (RFC 8058).

## Data rules

- Tables live in the Postgres schema `newsletters` of the shared `soroi` database. Migrations go to `drizzle.__newsletters_migrations`.
- The Send key and the webhook secret are encrypted (`encryption.ts`) and never go to the browser.
- `POST /api/send/events/<workspace>` is public. An event counts only with a good signature of that workspace's secret.
