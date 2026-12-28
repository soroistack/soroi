# Soroi Chat

Team chat in the Soroi suite: channels, direct messages, threads, mentions and files, live in the browser. Issue: KAA-58.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "chat" schema
pnpm db:migrate:test   # after `createdb soroi_chat_test`
pnpm seed              # #general, #design-review, #releases and #random in Acme
pnpm dev               # http://chat.soroi.localhost:3205
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026` (from the account seed), or open `/auth/dev` when `DEV_LOGIN` is set.

## What it does

- Channels per workspace. Anyone in the workspace can find and join one; the maker, owners and admins rename and archive it.
- Direct messages with one person, or notes to yourself.
- Threads under any message in a channel.
- Mentions with `@`, Activity for mentions, direct messages and replies in your threads.
- Unread channels in bold, a count for notices, and a "New" line where you stopped reading.
- Images and files up to 50 MB: pick, paste or drop them.
- Calls on Soroi Meet from the channel header or with `/meet Title`. The card shows who is in the call, a Join button, and the length afterwards. A call in a direct message shows a notice on every page.
- Live: new messages show at once in every open tab.
- Channels linked to a Telegram group, a Discord channel or a Slack channel, with messages both ways.
- Personal chats next to the workspace, for friends and family: start one by exact e-mail or an invite link, chat one to one or in a group, block someone, leave a group. Nothing of them shows in a workspace.
- MCP tools for the user's own agent: list channels, read messages, post a message.

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
