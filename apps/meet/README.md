# Soroi Meet

Video meetings in the browser. Start a meeting or plan one, send the link, and people join: members with their Soroi account, guests with a name. Camera, microphone, screen share and a grid of everyone, on a self-hosted LiveKit media server. Issue: KAA-78.

## Run it

Needs Node 24.7+ (`fnm use`), Docker for the media server, the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login.

```sh
pnpm install
cp .env.example .env   # set AUTH_SECRET
createdb soroi_meet_test
pnpm db:migrate        # auth tables, then the "meet" schema
pnpm db:migrate:test
pnpm sfu               # LiveKit in Docker on ports 7880-7882, keys from .env.example
pnpm dev               # http://meet.soroi.localhost:3235
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026` (from the account seed). Without Account running, set `DEV_LOGIN=mari@soroi.test` in `.env` and open `/auth/dev`.

## Test a call with two browsers

`pnpm e2e` opens Chromium twice with fake cameras and microphones: a member starts a meeting, a guest joins by the link, both see each other's video, then it checks microphone off, camera off and on, screen share and leaving. It needs `pnpm dev`, `pnpm sfu` and `DEV_LOGIN` in `.env`. Set `SHOTS=<folder>` to save screenshots.

## What it does

- New meeting opens a call at once. Plan makes a meeting with a time; its Calendar button opens Soroi Calendar with the event filled in and the link as the place.
- The page before the call asks for the camera and the microphone, shows the camera and a circle that moves with the voice, and says when the microphone works or why a device does not start. Guests type a name; nothing to install, no account.
- In the call: a grid of everyone, who is talking, who has the microphone off, who is a guest. A shared screen fills the main area.
- AI summary: a host turns it on in the call, and the host's own agent writes a summary and draws a whiteboard while people talk. Click the AI's tile to see both; later they are on the meeting's page.
- MCP tools for the user's own agent: `list_meetings`, `create_meeting`, `follow_call`, `write_summary`, `draw_whiteboard`, `read_summary`.

## Media server

LiveKit runs next to the app. The browser connects to `LIVEKIT_URL` (wss:// in production), then sends audio and video to the server on 7881/tcp and 7882/udp. The app signs join tokens with `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` and reads who is in a call from LiveKit's API (`LIVEKIT_API_URL`, default: `LIVEKIT_URL` over http).

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
