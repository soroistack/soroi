# Soroi Files

Files and folders for a workspace, like a Drive. Upload files or whole folders, preview them, share them with a link or with workspace members, and let your agent work with them over MCP. Issue: KAA-84.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "files" schema
pnpm db:migrate:test
pnpm dev               # http://files.soroi.localhost:3225
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026` (from the account seed). With `DEV_LOGIN=mari@soroi.test` in `.env`, `/auth/dev` signs in at once.

## What it does

- Upload with the buttons, or drop files and folders anywhere. Drop onto a folder row to upload into it. Drag rows onto a folder or a breadcrumb to move them.
- Images, PDF, video, audio and text files open in a preview. Everything else downloads.
- Download a folder, or tick several items, to get one zip. This works on share links too.
- "New version" replaces a file's content and keeps its links and shares.
- Files are private to the person who uploads them. Share a file or folder with workspace members (view or edit), or with a link (view or edit). An edit link lets visitors upload into the folder.
- "Docs and Sheets" lists the workspace's documents and sheets. They open in their own app.
- ⌘K finds files, folders, documents and sheets, and switches Soroi apps.
- The trash keeps items for 30 days, then deletes them for good. Trashed files count toward the storage limit.
- Agents list, search, read, upload and share files over MCP.

## Storage

File bytes go to an S3 bucket when the `S3_*` settings are set (Soroi Deploy sets them when you attach a bucket), else to the folder `FILES_DIR`. Each file can be up to `FILES_MAX_FILE_MB` (2048) and each workspace up to `FILES_WORKSPACE_QUOTA_GB` (20).

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
