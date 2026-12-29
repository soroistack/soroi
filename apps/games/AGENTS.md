# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, Drizzle on Postgres, oxlint/oxfmt, vitest. Login comes from `@soroi/auth`. There is no tRPC and no MCP: the site has no work an agent could do.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

games.soroi.dev is the home of the games: a page per game with its film and downloads, one Soroi login, and leaderboards. The games themselves live in their own repositories (`~/Code/tenths`, `~/Code/kickback`) and are downloaded from their GitHub releases.

The pages are open to everybody. Login is only for sending times. Games belong to a person, not to a workspace.

## Leaderboards

- A game sends the whole run: the track, the time and every input. `referee/tenths.wasm` drives it again with the game's own physics and only a time that comes out the same is saved. Never save a time that the referee did not see.
- The referee runs in a worker thread with a time limit, because a run comes from outside.
- The wasm comes from `crates/referee` in the game's repository. When the physics change, `RULES` goes up there and in `features/runs/tracks.ts`, the wasm is built again, and older runs are refused. Old rows stay in the database and off the boards.
- The daily track is open from two days back to one day ahead, so every time zone gets a whole day.

## Sign-in from a game

The game listens on a free port of 127.0.0.1 and opens `/desktop?port&state`. The person picks a leaderboard name there, and the page goes back to `http://127.0.0.1:<port>/callback` with a token (`gm_`). The redirect goes only to 127.0.0.1.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`. Data comes from route loaders. No data fetching in effects.

## Data rules

- Tables live in the Postgres schema `games` of the shared `soroi` database. Migrations go to `drizzle.__games_migrations`.
