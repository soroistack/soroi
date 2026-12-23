# Soroi Docs

Documents on real pages, to replace Microsoft Word. Write on A4 or Letter pages, with tables, images, fonts and page breaks. Download a .docx, print to PDF, or share a read-only link. Issue: KAA-39.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "docs" schema
pnpm db:migrate:test
pnpm seed              # 3 demo documents in Acme, the offer is shared
pnpm dev               # http://docs.soroi.localhost:3145
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026` (from the account seed).

## What it does

- Documents save 600 ms after the last edit. The server renders a document as HTML first, then the editor takes over.
- The editor shows real pages. A block that does not fit moves to the next page, and a heading moves with the block after it. Below 52.5rem width the pages turn into one long sheet.
- Print (Ctrl+P) gives the same pages as the screen, so "Save as PDF" is the PDF export.
- Download makes a .docx in the browser. "Import .docx" on the list reads a Word file into a new document.
- ⌘K finds documents by title at once and by text from the server. It also switches Soroi apps.
- Share gives a public link at `/s/<id>`. Its images load through the share id.
- Agents read and write documents as Markdown over MCP. A line with only `\pagebreak` is a page break.

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
