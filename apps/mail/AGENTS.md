# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

A calm place for the person's Gmail (KAA-37). Mail comes in by forwarding and from a Takeout `.mbox`, and goes out through the Gmail API as the person. No @soroi addresses, no outbound mail server, no scope that reads Gmail, no AI of its own. Do not add workspaces, rules, snooze, shared mailboxes or rich text without a decision in KAA-37.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code imports only types from `server/`. Page data comes from route loaders and suspense queries.

## Privacy

- A mailbox is one e-mail address of one person, not of a workspace. Its number (1 to 9) is in the page address. `/mail/all` (`ALL_BOXES`) shows all addresses of the person in one list, and is there only when they have more than one. Reads take a list of mailboxes (`mailboxesProcedure`), changes take one (`mailboxProcedure`): each thread, label and draft carries its own `box`, so a change in All goes to the right mailbox. Every query filters by the mailbox of the signed-in person (`requestMailbox`, `mailboxProcedure`). What belongs to someone else answers 404, the same as what does not exist.
- Text, people, subjects, label names, file names and Google tokens are sealed (`SEALED` in `platform/encryption.ts`, README, Encryption). A new column with content goes there and gets the type `Stored`.
- Lookups use HMACs with the mailbox's own key (`id_key`, `ref_keys`, `subject_key`, `name_key`), never the plain value.
- Agents are off for Mail until the person turns them on in Account (`defaultAccess`). There is no send tool: an agent writes a draft, the person presses Send. Tool answers mark mail text as data from strangers.

- The shared cookie alone does not open Mail, because every Soroi app receives it. The browser also needs Mail's own host-only cookie (`platform/browser-lock.ts`), which it gets at `/unlock` after Account confirmed it. `/mcp` takes only tokens signed with `MAIL_RELAY_SECRET`, which only Account and Mail hold. In a server route read the person through `requestUser` or `lockedRequest`, never `auth.withRequest(request)`.

## Keys and look

- Everything a person does with mail has a shortcut in `features/shortcuts/keys.ts`. The listener, the command list, the help, the hint bar and the hints on buttons all read that table. Bind a key with `useKeys` in the component that does the work.
- The folders are the tabs at the top, and H and L go through them. Labels stand beside the list, never in the tabs; on small screens one button opens them. Two addresses may have a label with the same name: pages and lists name a label by its name, not its id.
- An unread mail has a brighter row, bold text and a dot. A read one is muted.
- Fields outside a login carry `noAutofill`, so password managers stay away.
- Settings show what people change often. What they do once for an address is on the Gmail setup page.
- Folders are places (`threads/places.ts`). Spam and Trash show only in their own folder, never under a label, in Sent or in search.
- The list and one conversation are two pages, never side by side. After Archive or Trash the next conversation opens.
- A change shows at once and goes to the server after that (`useChangeThreads`). It can be undone.
- No borders. Fields and buttons stand out by their fill (`shell/look.ts`), and focus is a brighter one.

## HTML mail

- The stored HTML is as it came. `cleanHtml` cleans it each time it is shown, so a better cleaner also covers old mail.
- It shows only at `/api/mail-html/:id`, in a frame without `allow-scripts`, behind its own policy (`mailPolicy`). Never put mail HTML into the page itself.
- `nitro.config.ts` turns the suite's headers off for that route and for attachments, because a route rule replaces the handler's own headers. Keep that, and check the headers of a built server after a change there.
- Remote images load only after "Show images". They come straight from the sender's server, which then sees the reader's IP.
- A new trick goes into `clean-html.test.ts` first.
- Attachments always download, with a harmless content type.

## Mail in

- `receiver.ts` is an SMTP server that takes mail only for the hidden names in `mail.mailbox`. It never relays.
- Every way in ends in `fileMessage`: one transaction, one copy per Message-ID, threads by References first, then by subject for answers to our own mail.
- The raw message is the source: attachments are read from it, not stored apart.
- Spam is what the person marked. Its senders are kept as hashes (`mail.spam_sender`), and their new mail goes to Spam until a conversation is taken back. No filter of our own: Gmail stops the rest and does not forward it.
- Google's forwarding question is caught in `forwarding.ts` and shown in Settings. The person confirms it, the server never does so alone.
- Import: parts of 8 MB, sealed, then a worker files them. It goes on after a restart and leaves out what is already here.

## Mail out

- With more than one address, every mail shows its From field. A draft stays in the mailbox of the mail it answers, and `sender_id` says which address sends it. The copy of an answer stays in its conversation, the copy of a new mail goes to the sender's mailbox.
- `drafts.send` builds the mail, sends it and files our copy. Google may forward or export the same mail later: `copyOfGmailId` leaves it out.
- `features/google/testing/fake-google.ts` follows Google's docs. Change both when the call changes.

## Live updates

The bus behind `/api/events` is in-process: more than one process needs Postgres LISTEN/NOTIFY in its place.
