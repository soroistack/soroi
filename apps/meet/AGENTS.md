# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest, date-fns with `@date-fns/tz`. Login and workspaces come from `@soroi/auth`. Calls run on LiveKit (`livekit-client`, `@livekit/components-react` hooks only, no LiveKit styles).

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass. For a change to the call, also run `pnpm e2e` (two browsers with fake cameras, see README).

## Scope

Meet is lean on purpose (KAA-78): meetings with a link, guests with a name, camera, microphone, screen share, a participant grid, planned meetings that go to Soroi Calendar, and MCP tools. No chat, recording, lobby or waiting room, breakout rooms, phone dial-in or end-to-end encryption without a decision in KAA-78. AI works only through the MCP tools.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code imports only types from `server/`.
- Page data comes from route loaders and `useSuspenseQuery`. Effects only for media: the lobby's preview (`use-media-preview.ts`, plain `getUserMedia`).
- LiveKit's browser code stays out of the server build. `CallView` loads lazily when someone joins and only in the browser (`import.meta.env.SSR` branch in `RoomPage`); nothing else imports `livekit-client` or `@livekit/components-react`. With LiveKit in both builds the build ran out of memory under Deploy's 2 GB builder.
- The server does not use `livekit-server-sdk` for the same reason. `server/livekit.ts` signs LiveKit's HS256 tokens itself and calls the RoomService over Twirp JSON with `fetch`.

## Data rules

- Tables live in the Postgres schema `meet` of the shared `soroi` database. Migrations go to `drizzle.__meet_migrations`.
- A meeting belongs to a workspace. Every member lists, plans, edits and deletes every meeting of it.
- The link `meet.<domain>/<code>` is the only key. Codes are 10 random letters (`features/meetings/code.ts`), never guessable ids. Anyone with the link joins: a member with their account, everyone else as a guest with a typed name. There is no lobby.
- `room.lookup` and `room.join` are public procedures. `join` gives a LiveKit token for 10 minutes; a call goes on after it expires. The LiveKit room name is the meeting id. Each join gets its own identity (`<user id or guest>-<random>`), so one person can join from two tabs.
- The token's metadata says `{ guest }`. Tiles show "Guest" for people who are not members of the meeting's workspace.
- A call from Soroi Chat (KAA-79) is a row in `chat_call`, not in `meeting`. It opens by its link like a meeting, but never shows in the list, in the MCP tools or in Calendar, because people outside the chat must not get its link. Keep it out of every list.
- Chat makes and reads its calls at `POST /api/calls` and `GET /api/calls/<id>` with the relay token of `@soroi/mcp`. Both check that the person is in the workspace. A call in a personal chat (KAA-89) comes with `PERSONAL_SPACE` as its workspace, only from Chat; everyone with an account who opens its link counts as a member. The answer to who is in a call is 503 when LiveKit is down, never an empty list.
- A planned meeting has both `starts_at` and `ends_at`, at most 12 hours apart; an instant one has neither. Planned meetings that have not ended list first. The link works at any time.
- Calendar's Place field lists the person's meetings. Meet's release grants `soroi_calendar` select on the `meet.meeting` columns it reads (`scripts/release.ts`). Keep those columns, or change both apps.
- Calendar link: the Calendar button opens `calendar.<domain>/?title=&start=&end=&place=<link>`; Calendar fills in a new event and shows Join for a place that is a link. Meet never writes Calendar's tables. Agents do the same with `create_meeting`, then `calendar_create_event` with the link as `location`.
- "In the call" counts come from LiveKit's server API (`listRooms`, 2 s timeout). When LiveKit is down the list still loads, with no counts.
- The suite's `permissions-policy` turns the camera and the microphone off. Meet's `MEET_HEADERS` allow camera, microphone and display capture for its own origin only.
- Times print in the viewer's zone from the `soroi_tz` cookie (UTC on the very first visit). Labels use date-fns, not `Intl`, so server and client render the same text.
