# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Chat is team chat in one workspace (KAA-58): channels, direct messages between two people (or a note to yourself), threads, mentions, unread state, files and images, live updates, MCP tools, webhooks (KAA-75), bridges to Telegram, Discord and Slack (KAA-73), workspace emojis and reactions (KAA-74), and calls on Soroi Meet (KAA-79). The desktop app is KAA-59, and the phone app is `apps/chat-mobile` (KAA-60). Personal chats (KAA-89) are a space of their own next to the workspaces. Do not add private channels, group direct messages in a workspace, search, presence, typing dots or browser notifications without a decision in KAA-58.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code imports only types from `server/`.
- Page data comes from route loaders (`ensureQueryData`, `ensureInfiniteQueryData`) and suspense queries. No data fetching in effects.
- `features/messages/mentions.ts`, `message-text.ts` and `message-doc.ts` are pure. The first two are shared by the browser, the server and the MCP tools.

## Data rules

- Tables live in the Postgres schema `chat` of the shared `soroi` database. Migrations go to `drizzle.__chat_migrations`.
- Every channel of a workspace is public in it: anyone can read and join it. A direct message is readable only by its members (`channel.direct_key`, the sorted user ids).
- `#general` (`channel.is_default`) is made on first use. Everyone is in it; nobody can leave or archive it.
- Sending to a channel joins it. Archived channels take no new messages or files.
- `message.seq` is one sequence for all channels. Unread: top-level messages after `channel_member.last_read_seq` by someone else. `markRead` never moves the line back.
- A mention is stored as `<@user-id>` in the body. `encodeMentions` turns `@Name`, `@e-mail` and `@e-mail-name` of members into tokens on send and edit. In a direct message only its members can be mentioned.
- `message.notify` holds who gets a notice: mentions, the other side of a direct message and the people already in the thread, never the author. It drives the sidebar count and Activity.
- Thread replies do not show in the channel. The root keeps `reply_count`, `last_reply_seq` and `last_reply_at`.
- Deleting a message sets `deleted_at`, clears the body and deletes its files. A deleted root with replies stays as a placeholder.
- `messages.send` takes an id the client makes. A resent id returns the stored message and changes nothing.
- Changes over MCP keep the agent's client name in `message.via`.

## Formatted text

KAA-77. The body is plain text with a small, strict Markdown (`message-text.ts`): `**bold**`, `_italic_`, `~~strike~~`, `` `code` ``, ``` blocks, `[text](link)`, `> ` quotes, `- ` and `1. ` lists. MCP, sync and webhooks carry it as it is.

- What is not clear markup stays as typed: a single `*`, `_` inside a word, `x**2`, marks without an end. Messages from before KAA-77 must look the same. There is no escape character.
- One level only: no nested lists, no lists in quotes, no headings.
- Links are `http(s)` and `mailto` only. Messages render as React nodes. Never use `dangerouslySetInnerHTML` for them.
- The composer and the message editor are one Tiptap field (`MessageField`). `message-doc.ts` turns the body into its document and back. Every line is its own paragraph. A new format needs both directions and a round-trip test.
- A mention is plain `@Name` in the field; the server makes the token.

## Files

- `POST /api/files` takes one file as the raw body (`x-file-name`, `x-channel-id`, and `x-width`/`x-height` for images, measured in the browser). Up to 50 MB. Files live at `FILES_DIR/<2 chars>/<id>`; production mounts `/data`.
- Only PNG, JPEG, GIF and WebP whose bytes match show inline. Every other file downloads (`Content-Disposition: attachment`, sandbox CSP).
- `GET /api/files/:id` is a plain Nitro handler (`nitro.config.ts`): in dev, TanStack routes do not get image requests. The path has no file name for the same reason.
- `/api/from-files` lists Soroi Files as the person and copies a picked file, with the same limits as an upload (KAA-100). The browser measures an image from its Files address, because the server does not decode images.
- An upload that is never sent is deleted after a day.

## Webhooks

KAA-75. Set up in channel settings by the channel's maker, owners and admins. Channels only, not direct messages. Up to 10 per channel.

- Incoming: `POST /api/hooks/<secret>` posts to the channel. Slack-compatible: JSON or a form with `payload`, fields `text`, `username`, `icon_url` (https only); `blocks` and `attachments` give text only when `text` is missing. Slack markup (`<url|label>`, `<!here>`, entities) turns into plain text. `@Name` of a member becomes a mention. Answers like Slack: `ok`, `no_text`, `invalid_payload`, `no_service`, `channel_is_archived`, `msg_too_long`, `rate_limited` (20 burst, 1 a second, in-process).
- A webhook post has `message.author_id` = the webhook id and `bot_name`/`bot_icon_url` set. The UI shows a Bot mark. Deleting the webhook keeps its messages.
- Outgoing: every new message in the channel (replies too) queues a `message.created` event in `webhook_delivery` in the send's transaction. Posts from incoming webhooks queue none, so a receiver that posts back cannot loop. Edits and deletes send nothing.
- Events are signed like Standard Webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature: v1,<base64 HMAC>`, key `whsec_...`). The id stays the same on retries.
- The worker (`server-plugins/webhook-worker.ts`) polls every 15 seconds. 7 attempts: now, then 10 s, 1 min, 5 min, 30 min, 2 h, 6 h. Only 2xx counts; redirects fail. Finished rows go after 7 days.
- Production refuses http and private, loopback and link-local receivers, also when DNS points there at send time. Development and test allow them.

## Bridges

KAA-73. A channel can be linked to one Telegram group, one Discord channel and one Slack channel (`features/bridges`). Owners and admins connect them in channel settings. The bots belong to the workspace: its admin makes them and gives Chat the keys.

- One model for all three: `bridge_bot` (keys), `bridge` (a linked channel), `bridge_message` (which outside message is which Chat message) and `bridge_job` (what still has to go out). A service adds an `Adapter` and a `Dialect`; nothing else knows which service it is.
- Keys are sealed with a key derived from `AUTH_SECRET` (`secrets.ts`) and never leave the server. With a new `AUTH_SECRET` the bots must be added again.
- Every incoming event is checked: Telegram's secret token, Slack's signature with a 5 minute limit, and for Discord the bot's own Gateway connection.
- A message from outside has `author_id` = the bridge id, `bot_name` = the person and `via` = the service. The mapping row goes in first, in the same transaction, so an event sent twice makes one message.
- Only what people write crosses. A message never goes back to the link it came from; it does go to the channel's other links. Posts of other bots stay outside, and posts of incoming webhooks stay in Chat.
- An outside message notifies at most 5 named people. With more names it notifies nobody. `@here` and `@everyone` are plain text. Chat text cannot ping anyone outside.
- The side that wrote a message edits and deletes it. Telegram tells bots nothing about deleted messages, so those stay in Chat, and a bot deletes its own only for 48 hours.
- Outgoing messages go one by one per link, in order. `syncMessage` compares the outside copies with the message as it is now, so running it again is safe. Tries: now, then 5 s, 30 s, 2 min, 10 min; a 429 waits as long as the service asks.
- Files cross as links. Chat's files get a signed address that works while the channel is linked. Outside files open through Chat, for people of the workspace.
- The Discord Gateway connection lives in the app process (`discord-gateway.ts`). After a restart Chat reads the new channel messages it missed. It does not read missed thread replies, edits and deletes.
- `server/fakes` has a small server for each service, for the tests and demos. `TELEGRAM_API_URL`, `DISCORD_API_URL` and `SLACK_API_URL` point Chat at them.

## Calls

KAA-79. A call runs on Soroi Meet. Chat starts it, posts its card and follows who is in it.

- `chat.call` belongs to one message, the card. The message body is plain text ("Started a call") for MCP, sync, webhooks and Activity. The card is not in `sync.pull` yet.
- Only members of the channel get the card and the link: `calls/server/views.ts` joins `channel_member` on every read. Someone who reads a channel without being in it sees only the text. Never put the link in the message body.
- One running call per channel (`call_one_open`). Starting a second one returns the first. No calls in a note to yourself.
- Chat calls Meet's `/api/calls` as the person, with the relay token of `@soroi/mcp` (shared `AUTH_SECRET`, app `meet`). The worker asks as any current member of the channel, so a call goes on when its starter leaves the workspace. In a personal chat it asks as the starter, because there is no workspace to check.
- `server-plugins/call-worker.ts` asks Meet every 5 seconds about the running calls. A call ends 30 seconds after the last person left, and its length counts to the last time someone was seen. A call that nobody joins ends after 10 minutes, and so does one that Meet stops telling about.
- Deleting the card deletes the call's row. The meeting itself goes on for the people in it.
- The direct message notice (`IncomingCalls`) comes from `calls.open`, not from the event, so it survives a reload and goes away when the call ends.
- Without Meet in the suite (`meetRuns`) there is no call button, and `/meet` is plain text.

## Emojis and reactions

- A workspace emoji (`chat.emoji`) is a PNG, GIF or WebP (by its bytes) up to 256 KB with a unique `:name:` per workspace. Any member adds one; its uploader, owners and admins delete it. The image lives at `FILES_DIR` under the emoji id and is served by `GET /api/emojis/:id` (a Nitro handler, like files) to people of its workspace.
- `POST /api/emojis` takes one image as the raw body and the name in `x-emoji-name`. The server checks the bytes, the size, the name and the count (1,000 per workspace). "Add many" takes several images or a zip, up to 500 images: the browser unpacks the zip (`fflate`, no file over 256 KB), shows the names from the file names for a fix, and sends each image this way. The server never opens a zip.
- Bundle no Pepe or other fan art emojis (KAA-76): Pepe the Frog is Matt Furie's copyrighted character. Workspaces add their own images.
- Messages keep `:name:` as plain text. It shows as the image while the emoji exists, else as text. Standard emojis are stored as characters.
- Reactions live in `message.reactions` (jsonb, `[{ emoji, userIds }]`), not in a table: a reaction updates the row, so its `xid` changes and sync brings it. `setReaction` locks the row. A reaction is one standard emoji (`\p{RGI_Emoji}`) or an existing `:name:`, up to 20 different per message. Reading the channel is enough to react; reacting does not join it and sends no notice. Archived channels and deleted messages take none.
- The standard emoji list (`features/emojis/unicode-emojis.json`) comes from `emojibase-data` via `pnpm emoji:data` and loads on first use as its own chunk. Skin tones are left out. Recently used emojis are kept per browser in `localStorage`.
- Standard emojis show as Google Noto Emoji images from `public/emoji/noto-17` (`s/` static 64 px, `a/` animated 48 px, WebP; see its README). Text keeps the character; `NotoEmoji` draws the image with the character hidden beside it for copy and screen readers, and falls back to the character when there is no image. An emoji moves only on hover and never with reduced motion. The folder is cached as immutable, so a new Noto version gets a new folder. The Emojis page credits Noto (Apache 2.0 images, CC BY 4.0 animations).

## GIFs

KAA-129. KLIPY, only when `KLIPY_API_KEY` is set; else there is no button.

- A GIF is a message whose whole body is `[GIF: title](https://static.klipy.com/...)` (`gif-message.ts`). Only KLIPY's media hosts show inline, and the search leaves out a GIF with a file on another host. It has no Edit.
- The search goes through our server with `content_filter=high` (G rated), without any user id. KLIPY allows server calls only with its written approval (developers@klipy.com).
- KLIPY's rules: images load straight from its URLs, unchanged; never store, proxy or cache them; keep the order of results and do not filter them; the search field says "Search KLIPY". So KLIPY sees the IP address of everyone who sees a GIF.
- The picker opens on a search for reactions, not on KLIPY's trending list.

## Live updates

- `GET /api/events` is a server-sent event stream per person and workspace. Every change publishes an event after its transaction (`features/live/server/live-bus.ts`); the browser invalidates the matching queries.
- The bus is in-process. Running more than one process needs Postgres LISTEN/NOTIFY in its place.
- Message lists scroll bottom-up (`flex-col-reverse`), so the server-rendered page opens at the newest message.

## Personal chats

KAA-89, web only. `features/personal`. Chats with people outside any workspace, one to one or in a group.

- They use the tables of the workspace chats with `workspace_id` = `PERSONAL_SPACE` (`@soroi/suite/personal-space`), an id that no workspace has. Every query filters on the actor's workspace, so neither side reads the other. A database check keeps kind `group` in this space and kind `channel` out of it. A new query without that filter breaks the wall: `personal.test.ts` tests it.
- The browser uses the `personal.*` branch of the tRPC router. `personalProcedure` takes only a browser session. API tokens (phone, desktop), sync, push, MCP, webhooks, bridges, workspace emojis and Soroi Files do not reach personal chats.
- It looks like a messenger, not like a workspace: a list of chats with the last message, and bubbles (`PersonalShell`, `ChatList`, `PersonalChat`). A phone shows the list or the chat. Do not put channel parts (sidebar sections, threads, Activity) into it.
- The header's workspace switcher picks the space, "Personal" first (`useHeaderWorkspaces`). The cookie `soroi_chat_space` keeps the last one, and `/` opens it.
- An answer quotes one message of the same chat (`message.reply_to_id`). There are no threads: the server refuses `parentId` here and `replyToId` in a workspace.
- Routers that serve both spaces are functions of the procedure (`SpaceProcedure`). Components that serve both use `useSpaceApi` in place of `useTRPC`.
- Workspace pages show only the number of things that wait next to "Personal", never a name.
- Never say if an e-mail address has an account. A request is saved as typed and answers the same for every address. The sender sees "No answer yet" also after a decline. It reaches only a person who confirmed that address, main or extra. No e-mail is sent. 20 requests a day.
- An invite link works 7 days for everyone who has it. Each person has one, and a new one replaces it. The code is in the query, not in the path, so page paths in telemetry do not hold it.
- A group has up to 20 people, open invites included. A person invites only people they already chat with, and those accept first. Everyone in it can invite and rename. New people read the earlier messages. When the last person leaves, the group and its files are deleted.
- After a block nobody can write, react, call or add files in the one-to-one chat, and the blocked person's requests, links and invites do not arrive. Both stay in shared groups, but the blocked person's messages there give the blocker no notice, and their calls do not ring. The blocked person is not told.
- People see each other's account name. Only a request shows the sender's e-mail address.
- Release Account before Chat (its grant for `auth.user_emails`), and Meet before Chat for calls.

## Sync

For the desktop and phone apps. `channel`, `channel_member`, `message` and `attachment` have `xid`: the transaction that wrote the row last (insert default, `chat.stamp_xid` trigger on update). Nothing is hard-deleted, so there is no removed table.

- `sync.pull({ cursor })` returns, in one repeatable-read transaction, the workspace's channels and the person's direct messages, their own memberships with `lastReadSeq`, and messages and files of the channels they are in, changed from the cursor on. The next cursor is the oldest transaction still open, so a row can come twice but never gets lost.
- No cursor, a broken one, or one of another person or workspace gives `full: true` with the newest 200 messages per joined channel.
- Writes go through the normal mutations. Apps send `messages.send` with their own id, so a retried send is stored once.
- The apps call the same tRPC API with an API token (`ch_…`, scope `chat`, bound to one workspace). Account's database grant for `chat` includes `API_TOKENS`, so release Account before Chat.
- The desktop app (KAA-59, soroi-desktop `apps/soroi-chat`) opens `/desktop` with its loopback port and a PKCE challenge. The page sends back a one-time code, and `POST /api/mobile/token` swaps it for the token. The token never goes into an address.
- `POST /api/mobile/sign-out` with the token deletes it, so signing out in an app also ends its access here.
- The phone app opens `/mobile`, which works the same way and redirects to `soroichat://connect` (Expo Go and Expo web addresses work only on a local domain).

## Push notifications

`features/push`: the phone app registers its Expo push token with `push.register` (`chat.push_device`). `notifyPhones` sends through Expo's push service.

- Only mentions and the other side of a direct message get one. A plain thread reply gives none.
- It waits 4 seconds, so a person who reads the message on another screen gets none.
- A phone counts only while its API token is valid. Signing out calls `push.unregister`, which removes the phones of that API token. Expo's `DeviceNotRegistered` removes the phone too.
- Messages go out from the process that saved them. A restart in the 4 seconds loses them; the unread count stays right.
