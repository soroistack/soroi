# Soroi Photos

All your photos and videos in one place: a timeline by day, a map, search, albums with workspace and public sharing, and "on this day" memories. KAA-36.

## Run it

Needs Node 24.7+ (`fnm use`), ffmpeg and ffprobe on the PATH, the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "photos" schema
pnpm db:migrate:test
pnpm seed              # 117 photos and 3 videos for Mari, 5 albums (about 3 minutes, downloads are cached)
pnpm dev               # http://photos.soroi.localhost:3140
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026` (from the account seed).

## What it does

- Upload with the button, by dropping files or a folder anywhere. Originals stay as they are. The app reads EXIF, GPS and video metadata, and makes WebP copies for the grid and the viewer.
- The timeline groups by month and day, with the place of each day. The rail on the right shows years and a dot per month. Hover it to see the month, drag it to scroll.
- The map clusters photos with GPS and shows the newest one on each cluster.
- Search reads dates ("july 2024"), places, labels, descriptions, file names and album titles. An agent can label photos over MCP. The search page gives the prompt to copy.
- Albums are private, shared with the workspace (view or add), or public with a link at `/s/<token>`.
- Trash and Private have no tab. Open them from Go to (⌘K). The Albums page also links to the trash, and the trash deletes items for good after 30 days.
- Private keeps photos behind their own password. They leave the timeline, search, map, memories and albums. It locks when you leave the page, or after 10 minutes.
- Viewer keys: ← → to move, `i` for info, `f` for favorite, Delete for trash, Esc to close.

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
