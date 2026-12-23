# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`. sharp, exifr, ffmpeg and ffprobe handle the files. MapLibre with OpenFreeMap tiles draws the map.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Photos is a private library first: upload, timeline, map, search, albums, sharing, memories and a password-locked Private collection. There is no Favorites page: the heart stays, and search finds "favorites". The header has Photos, Albums and Map only. Trash and Private have no tab: ⌘K finds both, and the Albums page links to the trash. KAA-36 holds the open questions. Do not add these without a decision there: face grouping, Takeout or iCloud import, storage plans and quotas.

Desktop and phone apps that sync photos in are planned. Keep uploads friendly to them: one raw `POST /api/upload` per file, and the server skips a file it already has (SHA-256 per person), so a client can send everything it finds.

The desktop app (KAA-40, `soroi-desktop` `apps/soroi-photos`) gets a `ph_` API token from `/desktop`, like the Calendar desktop app. It asks `POST /api/known` which SHA-256 hashes the person has (trashed and Private items count) and uploads only the rest, with its zone in `x-time-zone`. Upload only: the app never deletes or downloads.

The phone app (KAA-41, `apps/photos-mobile`) signs in at `/mobile` (PKCE, one-time code swapped at `POST /api/mobile/token`, like Sheets) and gets the same `ph_` token, bound to the workspace the person picks. It backs up with `/api/known` and `/api/upload` like the desktop app. It sends the file's hash in `x-content-sha256`: the server refuses other bytes with 409 and answers with the hash it stored. Before "Free up space" deletes the phone's copies it asks `/api/known` with `stored: true`, which leaves out trashed items and items whose original is not whole on disk. It reads the library with the tRPC queries `media.*`. Keep their outputs stable or change the phone's `features/api/types.ts` with them.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`. Types for the UI come from `platform/router-types.ts`.
- Page data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects. The map is the one effect, because MapLibre needs the DOM.
- The viewer is the `?photo=<id>` search param on each list route. It is not a portal, so a deep link renders on the server.
- The timeline rail (`TimelineScrubber`) gives each month space by its photo count and maps to the real section heights only while scrolling, so the server can render it.

## Data rules

- Tables live in the Postgres schema `photos` of the shared `soroi` database. Migrations go to `drizzle.__photos_migrations`.
- Photos ignore workspaces (KAA-36, 2026-12-07). A library belongs to one person and looks the same whatever workspace is active. The header has no workspace switcher. Relay claims still carry a workspace; Photos reads only the person.
- Someone else sees an album, and the photos in it, only through their own `album_share` row: `view` to look, `add` to also add their own photos. The owner can share with people who share at least one workspace with them. Only the owner renames, shares or deletes an album.
- Files live on disk under `MEDIA_DIR`, never in Postgres: `<id[0:2]>/<id>/original`, `thumb.webp` (480 px high) and `preview.webp` (2048 px). The original is never changed.
- The same file (SHA-256) is stored once per person. Uploading a trashed copy brings it back. Uploading a file whose stored original is missing or cut puts the original back, and `/api/known` leaves such a file out while it is not in the trash, so the apps send it again.
- `taken_at` is the wall clock where the photo was taken, without a zone. EXIF first, then the QuickTime date, then the file's modified time in the uploader's zone. Format it as UTC on both server and client.
- Trash is a soft delete. "Delete forever" removes rows and files, and `server-plugins/trash-purge.ts` deletes every item trashed more than `TRASH_DAYS` (30) days ago, hourly.
- `/media/:id/:variant` is a plain Nitro route. It serves the owner, people who see the photo through an album shared with them, or anyone with `?s=<shareToken>` when that public album holds the photo. It answers Range requests, so videos seek.
- Turning the public link off clears the token. Turning it on makes a new one.
- Labels and descriptions come from the user or their own agent over MCP (`describe_photos`). The app runs no model.

## Private

- `media.locked` marks an item in the person's Private collection. Every library query (`ownLibrary`, `visibleMedia`, `ownIds`, album items) leaves locked items out. Only `ownPrivate` lists them. Add the same filter to any new query.
- Moving an item in removes it from every album and clears album covers that pointed at it.
- The Private password is per person (`photos.private_vault`, scrypt), apart from the Soroi account. There is no reset yet.
- Unlocking sets the `photos_private` cookie: an HMAC token for the person, 10 minutes, HttpOnly, SameSite=Strict. Leaving `/private` locks it again (`onLeave`).
- `/media` serves a locked item only to its owner with a valid unlock cookie, never through a share token, and with `Cache-Control: no-store`.
- Deleting from Private skips the trash.
