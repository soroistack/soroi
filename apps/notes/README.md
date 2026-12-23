# Soroi Notes

Pages for your notes, linked to each other. Paste images in, type `[[` to link a page, and share a page with a public read-only link. Linear: TSC-327.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "notes" schema
pnpm db:migrate:test
pnpm seed              # 4 demo pages in Acme, "Trip to Tartu" is shared
pnpm dev               # http://notes.soroi.localhost:3070
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026` (from the account seed).

## What it does

- Pages save 600 ms after the last edit. The server renders a page as HTML first, then the editor takes over.
- `[[` opens a page menu. Pick a page, or create a new one from the text you typed.
- Each page lists the pages that link to it.
- ⌘K finds pages by title at once and by text from the server. It also switches Soroi apps.
- Share gives a public link at `/s/<id>`. Its images load through the share id.

- Titles, texts and images are encrypted in the database with `NOTES_ENCRYPTION_KEYS`. How to switch it on, change the key and undo it: [docs/plans/encryption-at-rest.md](../../docs/plans/encryption-at-rest.md).

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
