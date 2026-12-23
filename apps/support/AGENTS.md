# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Support is a customer questions inbox (KAA-91), like a small Intercom or Crisp. Customers are people outside the workspace. They write in the chat widget, by e-mail or on a connected channel (Messenger, Instagram, WhatsApp); the team answers from one inbox. Team chat is Soroi Chat, bug and crash reports are Soroi Errors. No AI of its own: the user's agent reads and answers over MCP. Channels never include personal Messenger or Instagram accounts or marketing broadcasts (KAA-10). Do not add help-center articles, canned answers, tags, SLAs, ratings or several inboxes per workspace without a decision in KAA-91.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code imports only types from `server/`.
- Page data comes from route loaders and suspense queries. No data fetching in effects.
- `features/email/email-text.ts` is pure: address parsing, quote stripping, HTML to text.

## Data rules

- Tables live in the Postgres schema `support` of the shared `soroi` database. Migrations go to `drizzle.__support_migrations`.
- One `inbox` per workspace, made on first use (`ensureInbox`), named after the workspace. Its `public_key` is public (it sits in the script tag). `email_name` is unique across all workspaces.
- `conversation.number` counts per workspace (#1, #2). An advisory lock per workspace keeps two new questions from taking one number. Links are `/inbox/<number>`.
- `conversation.waiting` is true while the customer wrote last in an open conversation. `preview` and `last_message_at` follow the newest message.
- A team answer opens a closed conversation again unless it closes it. The first answer takes an unassigned conversation.
- Answers over MCP keep the agent's client name in `message.via`.

## Chat widget

- `public/widget.js` is plain JS without a build step, so it runs on any site. It draws in a shadow root, never in an iframe (every Soroi page sends `frame-ancestors 'none'`).
- Visitors have no account. The widget makes a random token, keeps it in localStorage and sends it as `x-visitor-token` (`?token=` for the event stream). Only its sha256 is stored, in `conversation.visitor_hash`. A visitor sees only their own latest conversation.
- A closed conversation stays closed: the visitor's next message starts a new one.
- `/api/widget/<key>/<action>` is public, with CORS. `inbox.allowed_origins` limits the sites; empty allows all. Messages are limited per visitor and per IP in memory.
- `/chat/<key>` is the same widget on a page of its own (`data-mode="page"`). `data-mode="none"` hides the button; the host page calls `SoroiSupport.open()`.

## E-mail

- Out: Resend with `RESEND_API_KEY`, from the `EMAIL_FROM` address with the inbox's name. Without a key, production sends nothing and development prints to the console. Tests collect mail in `testOutbox`.
- A team answer goes by e-mail when the customer wrote by e-mail, or left an address and has no widget open (`isVisitorOnline`, from the open event streams). `In-Reply-To` points at the customer's last e-mail.
- Every answer has Reply-To `<email_name>+<reply_key>@INBOUND_EMAIL_DOMAIN`. A reply there continues the conversation only when it comes from the conversation's customer; anyone else starts a new one.
- In: Resend Receiving posts `email.received` to `POST /api/email/inbound`, signed Svix-style with `RESEND_WEBHOOK_SECRET` (`webhook-signature.ts`). The webhook has no body, so `fetchReceivedEmail` reads it from Resend's API. The envelope recipients (`received_for`) come first, so a forwarded support address still finds the inbox. The same Message-ID twice is filed once.
- New conversations are e-mailed to `inbox.notify_email` (the person who opened Support first, changeable in Settings).

## Channels (Meta)

- `features/channels`. A `channel` row is one connected account. `external_id` is its id in the webhooks. `account_id` holds the webhook subscription: the Page (also for Instagram, which sends through it) or the WhatsApp Business account. A connected account belongs to one workspace: `connectChannel` checks it under an advisory lock, a unique index backs it up. A Page counts whole, so its Instagram account cannot go to another workspace.
- Only owners and admins connect and disconnect (`adminProcedure`, `currentAdmin`). A disconnect empties `token_encrypted` and keeps the row, so the conversations go on after a new connect.
- Tokens are encrypted with `CHANNEL_TOKEN_KEY` (AES-256-GCM). They never go to the browser, a log or an MCP answer. Between the Facebook login and the pick of a Page the person's token lives in an encrypted cookie for ten minutes. WhatsApp uses Meta's signup window instead (`whatsapp-signup-window.ts`); its script loads only in that dialog.
- In: `POST /api/meta/webhook`. The signature check runs over the raw bytes. A message is filed once, by Meta's message id in `message.external_id`. Unknown events and accounts get a 200, else Meta repeats them and then turns the webhook off. Names and pictures load after the answer to Meta. A take-back may come before its message: `channel_unsent` keeps the id, and the message is dropped when it comes.
- One open conversation per customer and account. A closed one stays closed: the next message starts a new one.
- `replyWindow` counts from `last_customer_message_at`: 24 hours, and 7 days for people on Messenger and Instagram when `META_HUMAN_AGENT` is on. WhatsApp takes only templates after 24 hours, and Support has none. Meta forbids agents after 24 hours, so an answer over MCP is refused then.
- An answer goes to Meta first and is saved only when Meta takes it. WhatsApp reports failures later in a webhook: `message.send_error`.
- A WhatsApp customer is known by `from_user_id`. The phone number is missing for people with a username.
- Files stay at Meta. `/api/channels/media/<message>/<index>` passes them on to members, only from Meta's hosts.
- `scripts/fake-meta` is a small Meta for local work and tests: login dialog, WhatsApp signup, Graph API, signed webhooks and a page to write as a customer. It follows Graph API v27.0; when `GRAPH_VERSION` changes, change both.

## Live updates

- `GET /api/events` streams one event per change in the workspace to the team. The widget has its own stream per visitor. The bus is in-process: more than one process needs Postgres LISTEN/NOTIFY in its place.
