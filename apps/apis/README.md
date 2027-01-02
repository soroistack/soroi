# Soroi APIs

API docs for a team, and public docs pages for everybody else. The descriptions come from an agent over MCP, from the desktop app Roundtrip or from an OpenAPI 3 file in JSON. Runs at apis.soroi.dev.

The same docs page also goes inside other people's apps, with `packages/laravel-apis`, `packages/node-apis` and `packages/python-apis`.

## Local

```sh
cp .env.example .env   # set AUTH_SECRET to the suite's local secret
pnpm install
pnpm db:migrate
SEED_WORKSPACE="My workspace" pnpm seed   # deletes the API projects of that workspace first
pnpm dev               # http://apis.soroi.localhost:3265
```

The seed makes two APIs: a published one at `/rannakohvik` and a private one, Rattaring.

Tests need a database `soroi_apis_test`: `createdb soroi_apis_test && pnpm db:migrate:test && pnpm test`.

## Sync from Roundtrip

Roundtrip works on its own, without an account. Sync is an option in its settings and is off by default. Until a person turns it on, the app must send nothing here. This is what the app does after that.

### Connect

1. Make a `verifier` (43 to 128 characters of `A-Z a-z 0-9 - _`), `challenge` = base64url(sha256(verifier)) and a random `state`. Listen on a free port of `127.0.0.1`.
2. Open `https://apis.soroi.dev/desktop?port=<port>&state=<state>&challenge=<challenge>` in the browser. The person sees the workspace and presses Connect.
3. The browser goes to `http://127.0.0.1:<port>/callback?state=<state>&code=<code>`. Check `state`.
4. `POST /api/desktop/token` with `{ "code", "verifier" }` answers `{ "token", "userId", "email", "workspace" }`. The code works once and for 2 minutes.

Keep the token in the keychain. It starts with `ap_`, belongs to one workspace, works for 365 days and opens only the calls below. When the person turns sync off, call `POST /api/desktop/sign-out` with the token and forget it. What is on the web stays there.

### Calls

Send `Authorization: Bearer <token>`. The body is the whole description, the same JSON as in the app, up to 5 MB.

| Call                    | What it does                                           |
| ----------------------- | ------------------------------------------------------ |
| `GET /api/projects`     | `{ "projects": [...] }`, the APIs of the workspace     |
| `POST /api/projects`    | Adds an API. Keep the `id` it answers next to the file |
| `GET /api/projects/:id` | One API, with its description in `api`                 |
| `PUT /api/projects/:id` | Puts a whole description in place of the old one       |

Each API comes back as:

```json
{
  "id": "0f4c...",
  "name": "Rannakohvik API",
  "version": 7,
  "url": "https://apis.soroi.dev/p/0f4c...",
  "publicUrl": null
}
```

`url` is the page for the team. `publicUrl` is null until the owner publishes the page.

Teammates and agents can save here too. Send the last `version` you saw as `If-Match: "7"`. If somebody saved after it, the answer is 409 and nothing changes: read the new one, let the person choose, then save. To see if something changed, compare `version` in `GET /api/projects`.

### Rules

- `folder`, the values a person typed in and all fields the format does not know are dropped. Leave them out anyway.
- A description with a real token in `headers` or in an example is refused. Write `{{token}}`.
- Publishing is only for a person in the browser. A new endpoint in a published API stays private until the owner adds it.

Errors are `{ "error": "text for the person" }`: 401 connect again, 403 not allowed, 404 no such API in this workspace, 409 somebody saved first, 422 the description has mistakes, a secret or is too big.

## MCP

Agents reach the tools through Account (`account.soroi.dev/mcp`) as `apis_list_projects`, `apis_get_project`, `apis_create_project` and `apis_save_project`. They cannot publish or delete.

## Production

Image: `apps/apis/Dockerfile` (context = repo root), release command `node .output/release.cjs`, health `/api/health`. Release Account first: it gives the role `soroi_apis` its rights.

| Env                                       | Value                                         |
| ----------------------------------------- | --------------------------------------------- |
| `BASE_URL`, `SOROI_DOMAIN`, `AUTH_SECRET` | As in the other apps                          |
| `POSTGRES_URL`                            | Account's database with the role `soroi_apis` |

Run one process. The one-time codes of the desktop sign-in are in its memory.
