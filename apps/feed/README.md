# Soroi Feed

A private feed for friends: share memes, videos and links to your groups, with reactions and comments. Issue: KAA-56. The phone app is KAA-57.

## Run it

Needs Node 24.7+ (`fnm use`), ffmpeg and ffprobe, the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "feed" schema
pnpm db:migrate:test
pnpm seed              # "Friends" (Mari, Jaan) and "Climbing" (Mari, Liis), with real link cards
pnpm dev               # http://feed.soroi.localhost:3195
```

Sign in as `mari@soroi.test`, `jaan@soroi.test` or `liis@soroi.test` with the password `soroi-demo-2026` (from the account seed). Mari is in both groups, Jaan only in Friends, Liis only in Climbing.

## What it does

- Post a caption with an uploaded image or video, or a link. Paste, drop or pick the file.
- Links from YouTube, TikTok, X, Reddit, Instagram and any article get a preview card.
- Groups: make one, add people you know, invite by link or e-mail, leave, and the owner removes members.
- Share one post to several groups. The feed shows everything from your groups, newest first, or one group.
- Reactions and comments on each post.
- MCP tools for the user's own agent: list groups, list the feed, read a post, share a link, comment and react.
