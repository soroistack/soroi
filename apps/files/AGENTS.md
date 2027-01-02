# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Files is a Drive for a workspace: folders, uploads, previews, trash, sharing, and MCP tools. KAA-84 has the decisions. Moving other apps' uploads into Files is a follow-up issue. Do not add it without a decision there.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`. `features/nodes/file-types.ts` is shared by the UI and the server.
- List data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects.

## Storage

- File bytes never go into Postgres. `blobStore()` picks S3 when all `S3_*` settings exist (Soroi Deploy sets them when a bucket is attached), else the disk folder `FILES_DIR`.
- Blob keys are `<workspaceId>/<uuid>`. A new version gets a new key, and the old blob is removed after the row points at the new one.
- Uploads stream: `PUT /api/upload` needs `content-length`, and the store checks the byte count (`SizeMismatchError`). Never buffer a whole file in memory.
- The S3 signer sends `UNSIGNED-PAYLOAD`. `sigv4.test.ts` checks it against AWS's published example. Keep that test when you change the signer.
- Limits come from env: `FILES_MAX_FILE_MB` (default 2048) and `FILES_WORKSPACE_QUOTA_GB` (default 20). `FILES_TOTAL_QUOTA_GB` (off by default) caps all workspaces together. Keep it under 4 on Soroi Deploy without a bucket: nightly copies skip a bigger folder. The trash counts toward the quota until it is purged.

## Access rules

- Every node has an owner and is private until it is shared. A share on a folder covers everything inside it. Workspace membership alone gives no access.
- Roles are `view < edit < owner`. All checks go through `accessTo` / `requireAccess` in `nodes/server/access.ts`. Do not query `node` by id without it.
- New nodes take the owner of their parent folder, so a file an editor adds to a shared folder stays in the owner's tree.
- An editor cannot trash or move the shared root itself, only things inside it.
- Link visitors (`?s=<token>`) never see owner names and cannot leave the shared folder. Turning a link off deletes the token; a new link gets a new one.
- Only the trashed node gets `trashedAt`. Its children are hidden through the ancestor chain, so restore brings back the whole folder as it was.

## Serving content

- `/api/content/:id` is a plain Nitro route. Images (no SVG), PDF, video and audio show inline. Text-like files are sent as `text/plain`. Everything else downloads as `application/octet-stream`.
- Every file except PDF gets a `sandbox` CSP. Nitro's rule headers replace the ones on the returned response, so `content-route.ts` copies the CSP from `serveContent` to `event.res.headers`. PDFs need the browser viewer and keep the CSP of the route rule in `nitro.config.ts`, which only allows framing from the same origin.
- Range requests must keep working: video seeking and the text preview use them.
- `/api/zip` (KAA-102) zips folders and selections while the client reads: one chunk of one file at a time, never a whole file or zip in memory. Already compressed types are stored, the rest is deflated. ZIP64 starts past 4 GB.
- The zip checks `accessTo` for each picked id and leaves out what the actor cannot see. Everything under a visible folder is in, except the trash. A missing blob skips that file, not the whole zip.
- Long selections come as a POST form with `id` fields, because they do not fit in a URL.

## Attach from Files

- `GET /api/attach` (one folder or a search) and `GET /api/attach/:id` (the bytes) serve the "Attach from Files" picker of Notes, Issues and Chat (KAA-100). Only their servers call it (`@soroi/suite/attach-files`), with the person's own session cookie. There is no app secret, so another app never gets more than the person has.
- The caller names the workspace the copy goes to (`?workspace=`). Files checks that the person is a member and has `view` on the file, in that workspace and not in the one Files has open.
- The other app stores a copy. Sharing in Files stays as it is, and later changes in Files do not reach the copy.

## WebDAV for desktop apps

- `/dav/` serves Files over WebDAV class 1 (KAA-101), so Burrow opens it like a network share through GVfs. It is a plain Nitro route, because TanStack routes do not take PROPFIND or MKCOL.
- Login is HTTP Basic with a `fi_` API token as the password. Desktop apps get one from `/desktop` (the same browser flow as Photos). The route never reads the session cookie, so a web page cannot act through it.
- The root holds two folders that are not in the database: `My files` and `Shared with me`. The top of `Shared with me` only lists shares; new items go inside a shared folder.
- WebDAV paths need unique names. A sibling with the same name gets a number (`a (2).txt`), oldest first. Writes still go through the services and `requireAccess`.
- DELETE puts the item in the Files trash. A full workspace answers 507, so the desktop shows "No space left".
- GET always downloads (`application/octet-stream`, `sandbox` CSP from `routeRules`), so a browser never renders a file from this origin.

## Docs and Sheets

- The Docs and Sheets lists read `docs.document` and `sheets.workbook` directly: only id, workspace id, title and updated time. Those apps' release scripts grant that (`grantFiles()`).
- When the grant or the table is missing, the list is empty. Never let it break a page or search.
- Files never reads document text or cells. `ops/launch/test-roles.sh` checks that.

## Data rules

- Tables live in the Postgres schema `files` of the shared `soroi` database. Migrations go to `drizzle.__files_migrations`.
- The trash is purged after 30 days by `server-plugins/purge-trash.ts`. Rows go first, then blobs: a failed blob delete leaves only an orphan object, never a row without bytes.
