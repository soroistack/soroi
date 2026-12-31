# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest, date-fns with `@date-fns/tz`. Login and workspaces come from `@soroi/auth`. Calls run on LiveKit (`livekit-client`, `@livekit/components-react` hooks only, no LiveKit styles).

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass. For a change to the call, also run `pnpm e2e` (two browsers with fake cameras, see README).

## Scope

Meet is lean on purpose (KAA-78): meetings with a link, guests with a name, camera, microphone, screen share, a participant grid, planned meetings that go to Soroi Calendar, an AI summary with a whiteboard that people's own AI writes during the call (KAA-174), and MCP tools. No chat, recording, transcript, lobby or waiting room, breakout rooms, phone dial-in or end-to-end encryption without a decision by the owner. AI works only through the MCP tools.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code imports only types from `server/`.
- Page data comes from route loaders and `useSuspenseQuery`. Effects only for media: the lobby's camera and microphone check (`use-device.ts`, plain `getUserMedia`, and `use-voice-level.ts`) and speech to text (`use-speech.ts`).
- LiveKit's browser code stays out of the server build. `CallView` loads lazily when someone joins and only in the browser (`import.meta.env.SSR` branch in `RoomPage`); only components that `CallView` loads import `livekit-client` or `@livekit/components-react`. The markup of the call is in `TileView`, `TopBarView`, `ControlBarView`, `LobbyView` and `PreviewView`, which know nothing of LiveKit, so the landing page's demos use the same parts. With LiveKit in both builds the build ran out of memory under Deploy's 2 GB builder.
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
- `features/summary` holds the AI summary: plain text and a whiteboard. A link is used again and again, so they belong to a `call` (from the first person in until the room is empty, `joinCall`), never to the meeting.
- Hosts are the members of the meeting's workspace. Any host turns the summary on or off, and only hosts open it, in the call and later on the meeting's page. It covers what was said before a guest came, so guests see only the AI's tile and "AI summary is on". Nobody is asked to confirm; the note stays visible while it is on.
- `call.summary_on` is null until someone chooses. "Always turn the AI summary on" (`person`) sets it only while it is null, so it never undoes a host who turned it off.
- A call from Soroi Chat has no `call` row, so it has no AI summary: `room.join` gives no ticket for it.
- There is no transcript. What people say (`call_line`) is shown to nobody, only the writing agent reads it, and `server-plugins/forget-words.ts` deletes it after 24 hours.
- Meet runs no speech model. While the summary is on, each person's browser turns their own microphone track into text (Web Speech API) and sends the final sentences. Chrome and others send the sound to their maker's service, except when the on-device model is installed. Phones are out: there the recognizer takes the microphone from the call. One call has one language, picked by a host.
- `room.join` gives a ticket (`summary/server/ticket.ts`, HMAC with `AUTH_SECRET`, 24 hours) for one call. It proves who speaks. Words count only while LiveKit shows that person in the room; when LiveKit does not answer, they count.
- A name and a sentence are one line of text (`oneLine`), and a guest's name ends in "(guest)", so nobody can write lines in another person's name.
- One agent writes a call at a time (`claimCall`, by MCP connection). Another one may go on when it is silent for 2 minutes. An agent follows a call with `follow_call` and `wait_seconds` (25 at most; Account's relay stops at 60), then uses `write_summary` (the whole text) and `draw_whiteboard` (adds, replaces or removes shapes by id).
- The whiteboard is a list of shapes (`summary/board.ts`). `board-drawing.ts` turns them into hand-drawn SVG with roughjs, view only. Not Excalidraw: it looks the same, but its bundle runs the build out of memory under Deploy's 2 GB builder.
- Open calls poll `summary.live` every 2 seconds.
- Calendar's Place field lists the person's meetings. Meet's release grants `soroi_calendar` select on the `meet.meeting` columns it reads (`scripts/release.ts`). Keep those columns, or change both apps.
- Calendar link: the Calendar button opens `calendar.<domain>/?title=&start=&end=&place=<link>`; Calendar fills in a new event and shows Join for a place that is a link. Meet never writes Calendar's tables. Agents do the same with `create_meeting`, then `calendar_create_event` with the link as `location`.
- "In the call" counts come from LiveKit's server API (`listRooms`, 2 s timeout). When LiveKit is down the list still loads, with no counts.
- The suite's `permissions-policy` turns the camera and the microphone off. Meet's `MEET_HEADERS` allow camera, microphone and display capture for its own origin only.
- Times print in the viewer's zone from the `soroi_tz` cookie (UTC on the very first visit). Labels use date-fns, not `Intl`, so server and client render the same text.
