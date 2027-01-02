# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Support is a customer questions inbox (KAA-91), like a small Intercom or Crisp. Customers are people outside the workspace. They write in the chat widget or by e-mail; the team answers from one inbox. Team chat is Soroi Chat, bug and crash reports are Soroi Monitor. No AI of its own: the user's agent reads and answers over MCP. Do not add help-center articles, canned answers, tags, SLAs, ratings or several inboxes per workspace without a decision in KAA-91.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code imports only types from `server/`.
- Page data comes from route loaders and suspense queries. No data fetching in effects.
- `features/email/email-text.ts` is pure: address parsing, quote stripping, HTML to text.

## Data rules

- Tables live in the Postgres schema `support` of the shared `soroi` database. Migrations go to `drizzle.__support_migrations`.
- One `inbox` per workspace, made on first use (`ensureInbox`), named after the workspace. Its `public_key` is public (it sits in the script tag). `email_name` is unique across all workspaces, and names like `admin` and `postmaster` are refused (`RESERVED_EMAIL_NAMES`).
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

- Out: Soroi Send with `SOROI_SEND_KEY`, or Resend with `RESEND_API_KEY`, from the `EMAIL_FROM` address with the inbox's name. Without a key, production sends nothing and development prints to the console. Tests collect mail in `testOutbox`.
- A team answer goes by e-mail when the customer wrote by e-mail, or left an address and has no widget open (`isVisitorOnline`, from the open event streams). `In-Reply-To` points at the customer's last e-mail.
- Every answer has Reply-To `<email_name>+<reply_key>@INBOUND_EMAIL_DOMAIN`. A reply there continues the conversation only when it comes from the conversation's customer; anyone else starts a new one.
- In: Soroi Send (`SOROI_SEND_WEBHOOK_SECRET`, and a `SOROI_SEND_KEY` with full access) or Resend (`RESEND_WEBHOOK_SECRET`, `RESEND_API_KEY`) posts `email.received` to `POST /api/email/inbound`, signed Svix-style (`webhook-signature.ts`). The webhook has no body, so `fetchReceivedEmail` reads it from the same API. The envelope recipients (`received_for`) come first, so a forwarded support address still finds the inbox. The same Message-ID twice is filed once.
- New conversations are e-mailed to `inbox.notify_email` (the person who opened Support first, changeable in Settings).

## Live updates

- `GET /api/events` streams one event per change in the workspace to the team. The widget has its own stream per visitor. The bus is in-process: more than one process needs Postgres LISTEN/NOTIFY in its place.
