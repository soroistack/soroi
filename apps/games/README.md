# Soroi Games

The home of the games: a page and downloads for each, one Soroi login, and leaderboards whose times are driven again on the server. Issue: KAA-163.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "games" schema
pnpm db:migrate:test
pnpm dev               # http://games.soroi.localhost:3275
```

With `DEV_LOGIN=mari@soroi.test` in `.env`, `/auth/dev` signs in at once.

## For the games

- `/desktop?port&state`: sign-in from a game that runs on this computer.
- `POST /api/runs` with `Authorization: Bearer gm_…`: a run as text. The server drives it again before it saves the time.
- `GET /api/board/<track>`: the leaderboard as tab-separated lines.
