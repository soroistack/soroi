# Soroi PDF

Read, mark up and fill in PDFs in the browser, and let your agent read and edit them over MCP. Issue: KAA-110.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "pdf" schema
pnpm db:migrate:test
pnpm dev               # http://pdf.soroi.localhost:3245
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026` (from the account seed). With `DEV_LOGIN=mari@soroi.test` in `.env`, `/auth/dev` signs in at once.

## What it does

- Upload with the button or drop PDFs on the list. Rename, download and delete from the list.
- The viewer has thumbnails, zoom, fit width, page jump, text search (⌘F) and text you can select and copy.
- Pages: rotate, delete, drag to reorder, add pages from another PDF, and split selected pages out to a new PDF.
- Mark up: highlight text, draw, add text and notes. Fill in form fields.
- Send to Sign: sends the PDF as it looks now to Soroi Sign, which collects signatures with Smart-ID or an e-mail code.
- Undo and redo every change. Save over the file or as a new one, download, or print.
- Agents list, read and search PDFs, fill forms, rotate, delete, reorder, extract, merge, mark up and upload over MCP.

## Storage

PDFs go to an S3 bucket when the `S3_*` settings are set (Soroi Deploy sets them when you attach a bucket), else to the folder `PDF_DIR`. Each PDF can be up to `PDF_MAX_FILE_MB` (100) and each workspace up to `PDF_WORKSPACE_QUOTA_GB` (10).

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
