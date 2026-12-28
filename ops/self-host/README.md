# Self-hosting Soroi

The Soroi apps run on your own server with Docker Compose: Postgres, Soroi Account and the apps you pick, behind Caddy with automatic HTTPS. Account signs people in to every app, and each app runs on its own subdomain.

Soroi Git runs on its own, as one program (see the end of this file). Soroi Deploy runs only on soroi.dev for now.

## What you need

- A Linux server with Docker and Docker Compose. 2 GB of memory runs Account and a few apps.
- A domain with a wildcard DNS record, `*.example.com`, that points at the server.
- Ports 80 and 443 open, so Caddy can get certificates.

## Start it

```sh
git clone --depth 1 https://github.com/soroistack/soroi.git
cd soroi/ops/self-host
cp .env.example .env
```

In `.env`, set your domain, the apps and four secrets. Make each secret with `openssl rand -base64 32`. The apps are: notes, issues, translate, secrets, design, posts, calendar, docs, files, pdf, sheets, photos, split, map, time, chat, support, mail, meet, analytics, monitor (Soroi Monitor: errors, uptime checks and status pages on status.<domain>). Calendar starts Notes too, because it shows the dated pages of Notes.

```sh
SOROI_DOMAIN=example.com
COMPOSE_PROFILES=notes,issues,calendar
AUTH_SECRET=...
POSTGRES_PASSWORD=...
SOROI_DB_PASSWORD=...
NOTES_ENCRYPTION_KEYS=...
```

Start everything, then make the first account. Without e-mail nobody can sign up, so the command makes it and prints a password.

```sh
docker compose up -d
docker compose exec account node .output/create-user.cjs you@example.com
```

Open https://account.example.com, sign in and create a workspace. Change the password in Security. Make an account for each person the same way. To share a workspace with them, set up e-mail (see Settings): Account invites people by e-mail.

## Settings

| Name | What it does |
| --- | --- |
| `SOROI_DOMAIN` | Your domain. Account runs at `account.<domain>`, Notes at `notes.<domain>`, and so on. |
| `COMPOSE_PROFILES` | The apps to run, comma-separated. Account always runs. The app switcher shows only these. |
| `AUTH_SECRET` | Signs sessions and the tokens Account sends to the apps. At least 32 characters. |
| `POSTGRES_PASSWORD` | The password of the Postgres superuser. |
| `SOROI_DB_PASSWORD` | The password of the apps' own database roles. |
| `MAIL_ENCRYPTION_KEYS` | Encrypts the mail in the database and in the `mail` volume. Mail does not start without it. **A lost key means lost mail.** The mail address and Google steps are in [apps/mail/README.md](../../apps/mail/README.md). |
| `NOTES_ENCRYPTION_KEYS` | Encrypts notes and their images in the database. Notes and Calendar do not start without it. **A lost key means lost notes**: keep a copy outside the server, apart from the backups. |
| `SOROI_VERSION` | Optional. An image tag: a commit of this repository. Default: `main`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional. Sign-in with Google. Redirect URL: `https://account.<domain>/auth/google/callback`. |
| `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Soroi Meet only. The keys of its LiveKit media server. Make the secret with `openssl rand -base64 32`. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional. E-mail through Resend. It turns on sign-up, invites by e-mail and password reset. |

Soroi Meet runs its own media server, LiveKit, next to it. Open ports 7881 (TCP) and 7882 (UDP) on the server's firewall: audio and video go straight there. Browsers find it at `livekit.<domain>`, which the wildcard record covers.

To add an app later, add it to `COMPOSE_PROFILES` and run `docker compose up -d` again.

## Updates and backups

Each app updates its own tables when it starts, so an update is a pull and a restart:

```sh
docker compose pull
docker compose up -d
```

A Notes from before December 2026 has no key yet. Make one, set `NOTES_ENCRYPTION_KEYS` in `.env`, update, and encrypt the notes from before with `docker compose exec notes node .output/encrypt.cjs`. Changing the key and the undo: [docs/plans/encryption-at-rest.md](../../docs/plans/encryption-at-rest.md).

Back up the database with `pg_dumpall`. Photos keeps the originals in the `photos` volume, Chat its files in the `chat` volume, Mail its messages (encrypted) in the `mail` volume, and Monitor keeps its error data in the `monitor` volume. Copy those too.

```sh
docker compose exec postgres pg_dumpall -U postgres > soroi.sql
```

### From Errors to Monitor

Soroi Errors is now Soroi Monitor, at `monitor.<domain>`. If you ran it as `errors`, move its database role and its data once:

```sh
docker compose stop errors
git pull
sed -i '/^COMPOSE_PROFILES=/s/errors/monitor/' .env
docker compose exec postgres psql -U postgres -c 'alter role soroi_errors rename to soroi_monitor'
docker compose pull
docker compose create monitor
docker run --rm -v self-host_errors:/from -v self-host_monitor:/to alpine cp -a /from/. /to/
docker compose up -d --remove-orphans
```

Then change `errors.` to `monitor.` in the DSNs of your apps. The `self-host_errors` volume stays as a backup.

## AI agents

Your agents connect to one MCP server, at `https://account.<domain>/mcp`. In Account, MCP, you set which apps each agent may read or change.

```sh
claude mcp add --transport http --scope user soroi https://account.example.com/mcp
```

## Soroi Git

The same program runs git.soroi.dev. Your copy keeps the database, repositories and SSH key in one folder, so a backup is a copy of that folder. It does not need Soroi Account.

It is one file for Linux on x86-64, and it needs git 2.40 or newer on the server:

```sh
curl -fLo plaingit https://git.soroi.dev/download/plaingit
chmod +x plaingit
./plaingit serve --data ./data --url http://localhost:3000
```

Open the address it prints and create the first account. That account becomes the admin. Behind a domain, start it with `--url https://git.example.com` so clone addresses use it. Run `./plaingit serve -h` for SSH, sign-up and OIDC options. More in [apps/git/README.md](../../apps/git/README.md).
