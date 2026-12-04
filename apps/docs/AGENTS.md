# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest, TipTap for the editor. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Docs replaces Word for everyday documents: offers, contracts, letters, minutes. Co-editing, comments, track changes, templates, version history and headers/footers are "later" in KAA-39. Do not add them without a decision there.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`. `features/documents/doc.ts` is shared by the editor, the server and `DocView`.
- Document data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects.

## Pages

- `page-layout.ts` is the page math and has tests. `components/pagination.ts` measures the blocks and puts gap widgets between them. Change the math in `page-layout.ts`, not in the plugin.
- Top-level blocks have only a top margin. A bottom margin collapses with the next block and makes the measured positions wrong.
- Print uses the same gaps: each gap becomes `break-after: page`. Keep the screen and print CSS in step, or the PDF gets other pages than the screen.
- The paper stays white in dark mode. Text colours in a document are the document's own.

## Word files

- `docx` (export) and `mammoth` (import) run in the browser and load only on use. Keep them out of the main bundle and out of the server.
- Export writes the font `name` from `FONTS`. The CSS fallbacks are only for screens without the Microsoft fonts.

## Data rules

- Tables live in the Postgres schema `docs` of the shared `soroi` database. Migrations go to `drizzle.__docs_migrations`.
- Documents belong to the workspace. Every member reads and edits every document.
- `document.text` is derived from `document.body` on every save. Never write it apart from the body.
- The server refuses a body the editor schema cannot open (`body-check.ts`). The editor would show such a body as empty and save over it.
- Images are rows in `docs.file` (bytea, 10 MB, no SVG). `/files/:id` is a plain Nitro route, because in dev Nitro hands `<img>` requests to Vite unless an explicit Nitro route matches.
- A file is served to members of its workspace, or with `?s=<shareId>` when that shared document contains the file.
- Turning sharing off clears `shareId`. Turning it on again makes a new one, so an old link never comes back.
