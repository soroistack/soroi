# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

PDF reads, marks up, fills and rearranges PDFs of a workspace. Signing lives in Soroi Sign: "Send to Sign" posts the current bytes to its `/api/import`. KAA-110 has the decisions. The desktop app (`apps/soroi-pdf` in soroi-desktop) does the same work locally. Docs PDF export is a different job and shares no code with this app.

## Engines

- The browser renders with pdf.js (`pdfjs-dist`): pages, the text layer, search and form widgets. `scripts/copy-pdfjs-assets.mjs` copies its cmaps, fonts and wasm to `public/pdfjs` before dev and build.
- Every change to a file is made with `pdf-lib`, in the browser and on the server. The server reads text and page counts with `unpdf` (pdf.js for Node).
- Keep it to these three. No pdfium, mupdf (AGPL) or a service that converts files.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`. `features/editing/` is shared by the editor and the MCP tools, so it must run in both.
- List data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects.

## Editing

- The editor keeps an `EditPlan` (pages, markups, form values) with undo and redo. Nothing is written until the person saves. Save runs `applyEdits` in the browser and uploads the new bytes, over the file or as a new one.
- Markup positions are in PDF user space of the source page, before the page's own rotation. Highlights, ink, text and images are drawn into the page content. Notes become real `/Text` annotations, so other readers show them.
- Uploads that need a password to open are refused. Encrypted PDFs without an open password show, but edits fail with `EncryptedPdfError`, because pdf-lib would write them back broken. Do not try to remove the encryption.
- MCP edit tools use the same `applyEdits`. They replace the file unless the agent passes `saveAs`.

## Storage

- PDF bytes never go into Postgres. `blobStore()` picks S3 when all `S3_*` settings exist, else the disk folder `PDF_DIR`. Blob keys are `<workspaceId>/<uuid>`. A replaced file gets a new key, and the old blob is removed after the row points at the new one.
- Uploads are read into memory, because the page count needs the whole file. `PDF_MAX_FILE_MB` (default 100) keeps that safe; do not raise it far without streaming to disk first.
- The S3 signer sends `UNSIGNED-PAYLOAD`. `sigv4.test.ts` checks it against AWS's published example. Keep that test when you change the signer.
- The workspace limit is `PDF_WORKSPACE_QUOTA_GB` (default 10).

## Access rules

- PDFs belong to the workspace, like documents in Docs. Every member reads and changes every PDF. There are no shares or links.
- Every read goes through `getPdf(db, actor, id)`, which checks the workspace. Do not query `pdf.file` by id without it.
- `/api/content/:id` answers 404 to people outside the workspace, not 403, so ids do not leak.

## Data rules

- Tables live in the Postgres schema `pdf` of the shared `soroi` database. Migrations go to `drizzle.__pdf_migrations`.
