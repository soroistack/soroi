# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Sheets is lean on purpose: sheets with tabs, cells with a value or a formula, bold, italic, alignment, three number formats (number, percent, euro), six fill colours, column widths, rows and columns in and out, copy and paste, .xlsx, .ods, CSV and TSV files in and out (`features/files`, the same as desktop `src/formats`), MCP tools and one public read-only link per sheet (`/v/<shareId>`). Do not add charts, other colours or number formats, merged cells, comments, or sharing with single people without a decision in KAA-38. Files keep values, formulas, bold and italic only.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`.
- Page data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects.

## Data rules

- Tables live in the Postgres schema `sheets` of the shared `soroi` database. Migrations go to `drizzle.__sheets_migrations`.
- A sheet (`workbook`) belongs to a workspace. Every member reads and changes every sheet.
- A cell row exists only while it has text or a format. `features/workbooks/format.ts` lists the formats; desktop `formula/format.rs` must match it.
- A share link (`workbook.share_id`) is random. Turning sharing off clears it, so the old link dies for good.
- Rows and columns are 0-based in the database, 1-based with letters for people.
- `cell.input` is what the person typed. Values are never stored: the browser and the MCP tools compute them with `features/formulas`.
- Row and column changes and tab renames rewrite the formulas of the whole sheet on the server (`features/formulas/refs.ts`), so references keep pointing at the same cells.
- The phone app (`apps/sheets-mobile`) signs in at `/mobile` (PKCE, one-time code swapped at `POST /api/mobile/token`) and gets the same `ss_` token as the desktop app. Like the desktop app it syncs whole sheets with `workbooks.list`, `workbooks.get`, `workbooks.put` and `workbooks.delete`. Keep those outputs stable or change the phone's `features/book/model.ts` with them.
- The phone keeps copies of `features/formulas`, `features/workbooks/format.ts`, `features/grid/geometry.ts` and `features/grid/selection.ts`; its `shared.test.ts` fails when they drift. Change both together.
- The editor writes cells at once and sends them in the background. It polls the sheet every few seconds, except while its own writes are on the way. The last write of a cell wins.

## Formulas

- Desktop Sheets (soroi-desktop `apps/soroi-sheets`) has the same engine in Rust. `src/features/formulas/cases.json` is the contract: change both engines and both copies of the file together.
- Numbers show with at most 12 significant digits. Errors: `#DIV/0!`, `#REF!`, `#VALUE!`, `#NAME?`, `#NUM!`, `#N/A` (wrong argument count), `#CYCLE!`, `#ERROR!` (a formula that does not parse).
