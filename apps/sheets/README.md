# Soroi Sheets

Spreadsheets for a workspace: tabs, formulas, copy and paste with other spreadsheet apps, and .xlsx, .ods, CSV and TSV files. Issue: KAA-38. The desktop app is soroi-desktop `apps/sheets`.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "sheets" schema
pnpm db:migrate:test
pnpm seed              # "Team budget 2027" and "Trip to Tartu" in Acme
pnpm dev               # http://sheets.soroi.localhost:3150
```

Sign in as `mari@soroi.test` with the password `soroi-demo-2026` (from the account seed), or open `/auth/dev` when `DEV_LOGIN` is set.

## What it does

- A list of the workspace's sheets. New sheet, or open an .xlsx, .ods, .csv or .tsv file as a new sheet.
- The grid: arrows, Shift to select, Ctrl+arrow to jump, Enter or F2 to edit, Tab, Escape, Delete. Ctrl+B bold, Ctrl+I italic, Ctrl+D fill down, Ctrl+R fill right, Ctrl+Z and Ctrl+Y undo and redo.
- Formulas: `+ - * / ^ & %`, comparisons and SUM, AVERAGE, MIN, MAX, COUNT, COUNTA, IF, IFERROR, AND, OR, NOT, ROUND, INT, ABS, SQRT, MOD, POWER, CONCAT, LEN, UPPER, LOWER, TRIM, LEFT, RIGHT, SUMIF, COUNTIF. Another tab is `Name!A1` or `'Tab name'!A1`. While you type a formula, a click adds a cell, a drag adds a range, Shift-click grows the last reference, and arrows (Shift for a range) point at cells. Each reference gets a colored box in the grid.
- Copy and paste: other apps get the shown values; a paste inside Sheets keeps the formulas and moves their references.
- Format: bold, italic, left, center or right, number, percent or euro, six fill colours, and clear formatting. A format stays on an empty cell.
- Share: one public read-only link per sheet at `/v/<id>`. Anyone with it sees every tab. Turning it off kills the link.
- Tabs: add, rename, move, delete. Insert and delete rows and columns; formulas follow.
- Files: open a file as new tabs. Download the sheet as .xlsx or .ods (every tab, formulas, bold, italic) or the open tab as .csv or .tsv. Copy the open tab as CSV.
- Shift+F11 adds a tab.
- MCP tools for the user's own agent: list and read sheets, create sheets, write, clear and format cells, add tabs, insert and delete rows and columns.

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
