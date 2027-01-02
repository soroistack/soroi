# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest, TipTap for the editor. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass. Ask before every commit.

## Scope

Notes is lean on purpose: pages, links between pages, images, public share links, a date and task state per page, a Tasks list, and ⌘K. Do not add issues, cycles, comments, reactions or real-time co-editing without a decision in TSC-327.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`. `features/pages/doc.ts` is shared by the editor, the server and `DocView`.
- Page data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects.

## Data rules

- Tables live in the Postgres schema `notes` of the shared `soroi` database. Migrations go to `drizzle.__notes_migrations`.
- Pages belong to the workspace. Every member reads and edits every page.
- `page.text` and `page_link` are derived from `page.doc` on every save. Never write them apart from the doc.
- A page link stores only the target id. Titles come from the `pages.list` cache, so renames show everywhere.
- `/api/from-files` lists Soroi Files as the person and copies a picked image into `notes.file`, with the same limits as an upload (KAA-100). Guests of a shared page do not get the button.
- Images are rows in `notes.file` (bytea, 10 MB, no SVG). `/files/:id` is a plain Nitro route, because in dev Nitro hands `<img>` requests to Vite unless an explicit Nitro route matches.
- A file is served to members of its workspace, or with `?s=<shareId>` when that shared page contains the file.
- Imports (`features/import`, page `/import`): the browser reads a Markdown folder or zip (Obsidian, Notion), shows a preview and sends finished docs. `page.import_id` is Notion's id, or the importing person with the vault name and path, so a second import updates and two people's vaults never mix. A page changed here after its import (`updated_at` > `imported_at`) is never overwritten. File import only (KAA-134).
- The same image uploaded twice to a workspace keeps one row in `notes.file`. A guest's upload matches only the guest's own images.
- Turning sharing off clears `shareId`. Turning it on again makes a new one, so an old link never comes back.
- The public view shows titles only for linked pages that are shared too.
- The desktop app (soroi-desktop `apps/soroi-notes`) and the phone app (`apps/notes-mobile`) call the same tRPC and file routes with an API token (`sn_…`, bound to one workspace). Keep the routes working with `Authorization: Bearer`.
- `/desktop` and `/mobile` never put the token in a URL: they redirect to `127.0.0.1` or `soroinotes://connect` with a one-time code, and the app swaps code + PKCE verifier for the token at `POST /api/mobile/token`. Pending codes live in memory for 2 minutes. Only a desktop app from before 2027 (no `challenge`) still gets the token itself.
- `POST /api/mobile/sign-out` with the token deletes it.
- A task is a page whose `plan.done` is not null. Its date is the due date. Tasks list at `/tasks` (open ones, soonest due first) and stay out of the Pages list. A task leaves the list only when it is ticked off, or moves to `/backlog` when it had no edit and no due date for the person's `notes.task_setting.backlog_days` (default 30, 0 = never). Calendar reads that setting too.
- `page.plan` holds the page's date and task state. Soroi Calendar reads it, and desktop soroi-notes uses the same JSON (`plan.rs`). Keep the shape in step with both.
