# AGENTS.md

games.soroi.dev is the home of the games: one page per game with its film, the browser version and the downloads. The games live in their own repository, https://github.com/soroistack/soroi-games, and the downloads come from its GitHub releases.

The branch `games-leaderboards` has sign-in and leaderboards for Tenths. They go live with its first release.

## Before you finish

Run `pnpm typecheck`, `pnpm lint` and `pnpm format`. All three must pass.

## Structure

- Feature folders: `src/features/<name>/components`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
