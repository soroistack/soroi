# Soroi Deploy MVP: replace the pm2 box

This branch strips Soroi Deploy down to what replaces the current hosting: one owner, your own Hetzner token, app
servers, apps from GitHub with env vars and a persistent folder, a Postgres database per app, and domains that
stay at your registrar (veebimajutus today). No billing, no sign-up, no domain buying, no AI model calls. AI agents connect over MCP (section 8).

People sign in through Soroi Account (the suite's central login, cookie `soroi` on the suite domain). Deploy
has no login pages of its own and reads users, workspaces and roles from Account's database
(`IDENTITY_DATABASE_URL`). Deploy works only in workspaces enabled with `pnpm workspace:enable` (1.7).
Production runs this code at https://deploy.soroi.dev since the switch on 2026-12-08
(`docs/plans/deploy-central-login.md`, repo root).

## How it fits together

```
                 your DNS host (veebimajutus): A records
                              │
        ┌─────────────────────┴───────────────────────┐
        ▼                                             ▼
 Old pm2 box (nginx + certbot + pm2)          App server 135.181.27.165 (CX23)
  └─ the old apps, until each one moves        Caddy (automatic HTTPS) + Docker + Soroi Deploy agent
                                               ├─ deploy.soroi.dev → Soroi Deploy (pm2, host Postgres)
                                               ├─ models, kaarel.dev, disc, home, planner …
                                               └─ dokkr-postgres (one database per app)

 GitHub push ──webhook──► Soroi Deploy ──► agent builds on the app server ──► zero-downtime swap
```

- Soroi Deploy runs on its own app server, outside Docker, behind the agent's Caddy (section 1).
- Apps move from the old pm2 box to the app server one at a time. When the old box runs nothing, delete it.

To move Deploy to another address: add its A record, change `BASE_URL`, add it to
`/etc/dokkr/local-sites.json` (1.5), update the four GitHub App URLs (section 2) and set `baseUrl` in
`/etc/dokkr/agent.json` on every app server, then `systemctl restart dokkr-agent`.

## What was cut

| Kept                                                                      | Cut                                                                |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Home (server cards, recent deploys), Apps, Servers, Databases, Domains    | Billing, Stripe, spend caps, card checks, the unpaid power-off job |
| SSH keys, Firewalls (under Advanced), Audit log, Settings, MCP, Approvals | Sign-up, superadmin UI                                             |
| GitHub App deploys, env vars, release command, rollbacks, deploy logs     | Domain buying (Porkbun, INWX), Hetzner DNS zones UI, GitLab        |
| Shared Postgres per app server, one database and `DATABASE_URL` per app   | Load balancers, certificates, volumes UI,                          |
| Persistent folder per app (new)                                           | networks, IPs, placement groups, snapshots, Storage Boxes UI       |
| Paste a `.env` file into an app (new)                                     |                                                                    |
| Landing page at `/` for signed-out visitors                               |                                                                    |
| Managed databases: create, connect, backups, restore (back since KAA-14)  |                                                                    |
| Database hosting page at `/database-hosting` (KAA-14)                     |                                                                    |

The cut features' server code is still in the repository. Only their pages, menu items and background jobs
are gone, so they are easy to bring back.

## 1. Soroi Deploy on its app server

Soroi Deploy runs on one of its own app servers, `ubuntu-4gb-hel1-1` (CX23, hel1, `135.181.27.165`), next to the
apps. It runs outside Docker: the monorepo clone in `/root/soroi` (app in `apps/deploy`), pm2 app `dokkr` on 127.0.0.1:3009, and its own
Postgres 16 on the host. It needs Node 24 (nvm), pm2 (`pm2 startup systemd`) and bun.

Never delete this server from Soroi Deploy: Soroi Deploy runs on it.

### 1.1 DNS

At the DNS host of kaarel.dev: `dokkr A 135.181.27.165`, no AAAA record.

### 1.2 Repository and deploy key

The code lives in the private repository `kaareloun/dokkr`. The server clones it with its own read-only
deploy key, `~/.ssh/github-deploy-dokkr` ("dokkr cx23" in GitHub → Settings → Deploy keys):

```bash
cd /root
GIT_SSH_COMMAND="ssh -i ~/.ssh/github-deploy-dokkr -F /dev/null" git clone git@github.com:kaareloun/dokkr.git
cd dokkr && git config core.sshCommand "ssh -i ~/.ssh/github-deploy-dokkr -F /dev/null"
```

### 1.3 Database for Soroi Deploy

`apt install -y postgresql gnupg unzip`, then:

```bash
sudo -u postgres psql -c "CREATE ROLE dokkr LOGIN PASSWORD '$(openssl rand -hex 24)';"   # note the password
sudo -u postgres psql -c "CREATE DATABASE dokkr OWNER dokkr;"
```

Postgres listens on localhost only. The nightly copy of Soroi Deploy's database (1.9) uses this host's `pg_dump` and `gpg`.

### 1.4 `.env`

Create `/root/soroi/apps/deploy/.env` (mode 600, never commit it):

```bash
APP_ENV=production
VITE_APP_ENV=production
BASE_URL=https://deploy.soroi.dev
POSTGRES_URL=postgres://dokkr:<password>@localhost:5432/dokkr
# Soroi Account's database (schema "auth"). Deploy reads it and only updates auth.sessions (last seen,
# sliding expiry). Deploy starts and /api/health stays ok without it; sign-in then fails.
IDENTITY_DATABASE_URL=postgres://deploy_reader:<password>@<identity host>:5432/soroi
# The suite domain: the "soroi" session cookie is shared with every app on it.
SOROI_DOMAIN=soroi.dev
VITE_SOROI_DOMAIN=soroi.dev
AUTH_SECRET=<openssl rand -base64 48>
# Also set in Account's env (same value): Account signs Deploy's MCP relay tokens with it.
DEPLOY_RELAY_SECRET=<openssl rand -base64 48>
ENCRYPTION_KEYS=v1:<openssl rand -base64 32>
# Who gets the security alerts, comma-separated, and the Resend key that sends them.
OPERATOR_EMAILS=
RESEND_API_KEY=
# Prices in the UI are Hetzner's own. Hetzner bills you directly.
DOKKR_MARKUP_PCT=0

# GitHub App (section 2)
GITHUB_APP_ID=
GITHUB_APP_SLUG=
GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----\n"
GITHUB_WEBHOOK_SECRET=<openssl rand -hex 32>
GITHUB_APP_CLIENT_ID=
GITHUB_APP_CLIENT_SECRET=
```

Keep `ENCRYPTION_KEYS` safe: it encrypts the Hetzner token and every app's env values. Without it they are lost.

`OPERATOR_EMAILS` and `RESEND_API_KEY` are required: security alerts and domain renewals go through them, and Soroi
Deploy does not start without them. Password resets and sign-in emails come from Soroi Account.

### 1.5 Caddy in front of Soroi Deploy

The agent owns Caddy on ports 80 and 443 and rewrites its whole config on every deploy. It adds every site in
`/etc/dokkr/local-sites.json` to that config, with HTTPS and compression. You write the file by hand. Soroi Deploy
never sends it, and an app cannot take its domain.

```bash
echo '[{ "domain": "deploy.soroi.dev", "upstream": "127.0.0.1:3009" }]' > /etc/dokkr/local-sites.json
systemctl restart dokkr-agent    # loads Caddy at start
```

Caddy keeps no access log: URLs carry one-time tokens (OAuth codes, GitHub setup).

### 1.6 Deploy

```bash
cd /root/soroi/apps/deploy
bash ops/mvp/deploy.sh     # nvm Node 24, pnpm via corepack, build, agent, migrate, pm2 start, health check
pm2 save
curl -s https://deploy.soroi.dev/api/health    # {"status":"ok",...}
```

If a deploy breaks Soroi Deploy, `.output-prev` holds the last build: `mv .output .output-bad && mv .output-prev .output && pm2 reload dokkr`.

### 1.7 Owner workspace and Hetzner token

Sign up in Soroi Account and make a workspace there. Then enable Deploy for it and give Deploy the token:

```bash
cd /root/soroi/apps/deploy
corepack pnpm workspace:enable kaareloun@gmail.com    # or the exact workspace name, or its id
corepack pnpm hetzner:add-project apps                 # asks for a Hetzner API token
```

`workspace:enable` gives the Soroi workspace a Deploy settings row with the same id and the owner quota.
Every other Soroi workspace sees "Deploy is not enabled", so a new sign-up cannot spend your Hetzner token.
Every member of an enabled workspace may approve plans. Names, members and invites are managed in Account.

Make the token in the Hetzner Console → your project → Security → API tokens → Read & Write. Use a new,
empty project (for example "apps"), so Soroi Deploy sees only its own servers. Then open https://deploy.soroi.dev:
it sends you to the Account login and back.

### 1.8 Releasing Soroi Deploy

A push deploys nothing. To release: GitHub → Actions → `deploy-release` (repo root workflow) → Run workflow with
`release` on. It builds `.output-next` and the agent on GitHub (the 4 GB server cannot spare the memory), uploads the
tar, checks out the commit in `/root/soroi` and runs `ops/mvp/deploy.sh` with `DOKKR_PREBUILT`. With it the script
only installs, migrates and swaps. The repo secrets `HOST` (`135.181.27.165`), `USER` (`root`), `SSH_KEY` and
`HOST_FINGERPRINT` (the server's ECDSA key: `ssh-keygen -l -f /etc/ssh/ssh_host_ecdsa_key.pub | cut -d' ' -f2`)
are set in `soroistack/soroi`.

### 1.9 Locked backup bucket (before any database)

Every night Soroi Deploy copies each app database and its own database, encrypted with gpg, to a Hetzner Object
Storage bucket with Object Lock in COMPLIANCE mode. Each copy is kept 30 days, and nobody can delete or change
it sooner: not Soroi Deploy, not someone who takes over an app server, not you. App servers never get
the storage key: Soroi Deploy gives them one-time upload links. Soroi Deploy refuses to add a database until this is set up.

1. Hetzner Console → Object Storage → Create bucket: a location (e.g. fsn1), a name (e.g. `kaarel-dokkr-backups`),
   private, and **Object Lock on**. Object Lock can only be turned on when the bucket is created.
2. Hetzner Console → Security → S3 credentials → Generate. Note the access key and secret key.
3. Set 30 days of COMPLIANCE retention as the bucket default, and delete copies after that, on your machine with
   the AWS CLI (`pacman -S aws-cli`):

```bash
export AWS_ACCESS_KEY_ID=<access key> AWS_SECRET_ACCESS_KEY=<secret key>
E=https://fsn1.your-objectstorage.com B=kaarel-dokkr-backups
aws --endpoint-url $E s3api put-object-lock-configuration --bucket $B --object-lock-configuration \
  '{"ObjectLockEnabled":"Enabled","Rule":{"DefaultRetention":{"Mode":"COMPLIANCE","Days":30}}}'
aws --endpoint-url $E s3api put-bucket-lifecycle-configuration --bucket $B --lifecycle-configuration \
  '{"Rules":[{"ID":"expire","Status":"Enabled","Filter":{"Prefix":""},"Expiration":{"Days":31},"NoncurrentVersionExpiration":{"NoncurrentDays":1}}]}'
aws --endpoint-url $E s3api get-object-lock-configuration --bucket $B   # must show COMPLIANCE, 30 days
```

COMPLIANCE cannot be shortened or turned off later. Every copy is billed for its 30 days.

4. Add to `/root/soroi/apps/deploy/.env` on the Soroi Deploy server, then deploy again (`bash ops/mvp/deploy.sh`):

```bash
OFFSITE_S3_ENDPOINT=https://fsn1.your-objectstorage.com
OFFSITE_S3_REGION=fsn1
OFFSITE_S3_BUCKET=kaarel-dokkr-backups
OFFSITE_S3_ACCESS_KEY=<access key>
OFFSITE_S3_SECRET_KEY=<secret key>
OFFSITE_BACKUP_PASSPHRASE=<openssl rand -base64 32>
```

5. Put `OFFSITE_BACKUP_PASSPHRASE` and `ENCRYPTION_KEYS` in your password manager. Without the passphrase no
   copy can be read; without `ENCRYPTION_KEYS` the env values in Soroi Deploy's own copy cannot be read.

Copies start after 01:00 UTC each night (03:00 in Tallinn in winter). A new database gets its first copy within
15 minutes. Soroi Deploy's own database is copied too, as `dokkr/<date>.dump.gpg`. The shared Postgres page shows the
last copy of each database and any error.

Apps with a persistent folder (Soroi Monitor's SQLite, Soroi Git's repositories) get a copy of the folder each night
too, as `data/<server>/<app>/<date>.tar.gpg`: a tar, encrypted with the same passphrase. SQLite files are copied
while the app is paused for a few seconds; everything else is packed while the app runs. Folders over 4 GB are
skipped, and each skipped or failed copy is in the alert e-mail. The app's Settings tab shows the last copy, the kept copies and any error. The same 30-day lock and
lifecycle rule cover the `data/` prefix; the bucket needs no change.

Managed databases get one backup each night too, as `databases/<database id>/<time>.sql.gpg.part00`, `.part01` and so
on: a `pg_dumpall` of the whole database, encrypted with the same passphrase and cut into 4 GB parts. Restore one from
the database's Backups tab. By hand, download all its parts, then join them in order:

```bash
cat *.sql.gpg.part* | gpg --decrypt | psql -d postgres
```

## 2. GitHub App

github.com → Settings → Developer settings → GitHub Apps → New GitHub App:

| Field                                          | Value                                                                                        |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Name                                           | `Soroi Deploy` (slug `soroi-deploy`, goes to `GITHUB_APP_SLUG`)                              |
| Homepage URL                                   | `https://deploy.soroi.dev`                                                                   |
| Callback URL                                   | `https://deploy.soroi.dev/api/git/github/setup`                                              |
| Request user authorization during installation | on                                                                                           |
| Setup URL                                      | `https://deploy.soroi.dev/api/git/github/setup`, "Redirect on update" on                     |
| Webhook                                        | active, URL `https://deploy.soroi.dev/api/webhooks/github`, secret = `GITHUB_WEBHOOK_SECRET` |
| Repository permissions                         | Contents: Read-only. Metadata: Read-only. Commit statuses: Read and write.                   |
| Subscribe to events                            | Push                                                                                         |
| Where can it be installed                      | Only on this account                                                                         |

Then copy: App ID → `GITHUB_APP_ID`, Client ID → `GITHUB_APP_CLIENT_ID`, a new client secret →
`GITHUB_APP_CLIENT_SECRET`, a new private key → `GITHUB_APP_PRIVATE_KEY` (one line, `\n` for line breaks, in
double quotes). Restart Soroi Deploy (`pm2 restart dokkr`) so it reads the new `.env`.

In Soroi Deploy: Apps → New app → Connect GitHub. Install the app on the repositories you want to deploy.

## 3. The app server

The app server is `ubuntu-4gb-hel1-1` (CX23, 2 vCPU, 4 GB), which also runs Soroi Deploy. For another one:
Soroi Deploy → Servers → New server. Keep Ubuntu 24.04 and an x86 type: Soroi Deploy then sets it up for apps (Docker,
Caddy with automatic HTTPS, the Soroi Deploy agent, ports 80 and 443 open). Add your SSH key (`~/.ssh/hetzner.pub`)
so you can still log in as root.

Size: builds run on the app server, and rehviekspress's turbo build is the heaviest. If 4 GB gets tight with
Soroi Deploy on the same server, move up to **CX33** (4 vCPU, 8 GB). Resize later from the
server page; resizing needs the server off for a minute.

Turn on **Daily backups** in the wizard (Hetzner keeps 7 daily images of the whole server, +20% of the
server price). It is a second safety net next to the database backups, not a replacement: a restore brings
back the whole server as it was that night.

The server shows "Ready" when the agent has called home (a few minutes after launch).

## 4. Move one app

Do this per app. Start with a simple one (kaarel.dev or models.kaarel.dev), then the rest.

1. **New app** → pick the repository and `main` → pick the app server. Soroi Deploy builds with the repo's
   `Dockerfile` if there is one, otherwise Railpack detects Node, Bun, pnpm and so on.
2. **Settings** before the first real deploy, if needed:
   - _Port_: Soroi Deploy sets `PORT` itself and routes to it. The apps already read `PORT`, so the default 3000 works.
     Do not set `PORT` as an env var (the `.env` paste skips it).
   - _Build / start command_: only when detection guesses wrong (see the table below).
   - _Release command_: runs before traffic moves, e.g. `pnpm db:migrate`.
   - _Persistent folder_: for apps that write files, e.g. `/app/data`. Files there survive deploys. Railpack
     builds put the app in `/app`; with your own Dockerfile use its `WORKDIR`.
   - _Memory_: 512 MB by default per app. Raise it for heavy apps.
3. **Env** → _Paste a .env file_: paste `/root/<app>/.env` from the old box. Values are stored encrypted and
   never shown again.
4. **Database** (apps with Postgres): _Add Postgres_ gives the app its own database and sets `DATABASE_URL` and
   `PG*`. Do this after the paste: it replaces the old `DATABASE_URL`. To bring the data along, see section 5.
5. **Deploy** and watch the log. The deploy goes live only after the health check passes. The app is
   reachable once it has a domain (step 7).
6. **Files** (apps with a persistent folder): copy the data in, see section 6.
7. **Domains** → add `models.kaarel.dev` (DNS stays where it is). Soroi Deploy shows the A record. At
   your DNS host, change the existing A record for that name from the old box's IP to the app server's IP.
   Delete any AAAA record for the name. Soroi Deploy checks every 5 minutes and turns on HTTPS by itself. The Domains
   page lists every domain with its status and the record to set.
8. When the domain shows _Active_, stop the old process: `pm2 delete <name> && pm2 save`. Remove its nginx
   site and run `nginx -t && systemctl reload nginx`. Remove the GitHub Actions deploy workflow from the app's
   repository (or its `HOST` secret), because Soroi Deploy deploys on push now.

Tip: lower the TTL of the A record a day before the switch, so a mistake can be undone fast.

### Notes per app

| App                | What to set in Soroi Deploy                                                                                                                                                                                       |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| models.kaarel.dev  | Bun app. Start command `bun .output/server/index.mjs` if detection picks another one.                                                                                                                             |
| disc.kaarel.dev    | Check its `pm2.config.cjs` for the start command and copy it to Settings.                                                                                                                                         |
| kaarel.dev         | As above.                                                                                                                                                                                                         |
| home.kaarel.dev    | Bun, `server.mjs`. Persistent folder `/app/data` (holds `board.json`). Env `TZ=Europe/Tallinn`. Copy `data/board.json` in (section 6). Update the MCP URL only if the domain changes.                             |
| planner.kaarel.dev | Bun, `server.mjs`. Persistent folder `/app/data`. Copy `data/` in.                                                                                                                                                |
| rehviekspress.ee   | pnpm + turbo monorepo. Build command `pnpm build --filter=@acme/tanstack...`, start command `pnpm --filter @acme/tanstack start`, release command `pnpm db:migrate`. Memory 1024 MB or more. Database: section 5. |
| rehvivordlus.ee    | Second Soroi Deploy app from the same repository: build `pnpm build --filter=@acme/listing...`, start `pnpm --filter @acme/listing start`.                                                                        |
| leads.kaarel.dev   | Has a `docker-compose.yaml` and firecrawl. Leave it on the old box for now.                                                                                                                                       |
| deals.kaarel.dev   | A background worker with no web page and the `claude` CLI. Soroi Deploy apps need an HTTP health check, so leave it on pm2 for now.                                                                               |

## 5. Move a Postgres database

1. In Soroi Deploy, app → **Database** → _Add Postgres_. The tab shows how to reach it through an SSH tunnel and the
   password, once.
2. Dump on the old box and restore through the tunnel from your machine:

```bash
ssh root@<old box IP> "pg_dump --no-owner --no-acl -Fc '<old DATABASE_URL>'" > app.dump
# Open the tunnel exactly as the Database tab shows, then:
pg_restore --no-owner --no-acl -d "postgres://<role>:<password>@localhost:<tunnel port>/<database>" app.dump
```

3. Deploy the app. Its `DATABASE_URL` already points at the new database. If you paste a `.env` again later,
   leave `DATABASE_URL` out of it, or it replaces the new one.

Locked copies start by themselves with the database (1.9). Test a restore before you rely on it, on your
machine:

```bash
export AWS_ACCESS_KEY_ID=<access key> AWS_SECRET_ACCESS_KEY=<secret key>
E=https://fsn1.your-objectstorage.com B=kaarel-dokkr-backups
aws --endpoint-url $E s3 ls --recursive s3://$B/postgres/          # pick the newest copy of the database
aws --endpoint-url $E s3 cp s3://$B/postgres/<server>/<db>/<date>.dump.gpg copy.dump.gpg
gpg --decrypt --output copy.dump copy.dump.gpg                       # asks for OFFSITE_BACKUP_PASSPHRASE
createdb drill && pg_restore --no-owner --dbname drill copy.dump && psql drill -c '\dt'
```

To restore for real, open the SSH tunnel from the app's Database tab and run
`pg_restore --clean --if-exists --no-owner --dbname "<tunnel URL>" copy.dump`, then restart the app.

A persistent folder comes back into a new folder only, never over the live one. On the Soroi Deploy server, as root
so the files keep their owners (the key is on the app's Settings tab, or ask an agent for `list_app_data_copies`):

```bash
cd /root/soroi/apps/deploy && pnpm data-copy:fetch data/<server>/<app>/<date>.tar.gpg /root/restore/<app>-<date>
ls -ln /root/restore/<app>-<date>                                    # look before you put anything back
```

To put it back: stop the app in Soroi Deploy, then copy the folder next to the app's volume and swap it by hand:

```bash
rsync -a --numeric-ids /root/restore/<app>-<date>/ \
  root@<app server IP>:/var/lib/docker/volumes/dokkr-data-<app slug>/restored/
ssh root@<app server IP>
cd /var/lib/docker/volumes/dokkr-data-<app slug>
mv _data broken-<date> && mv restored _data                          # keep broken-<date> until the app works
```

Then start the app (Deploy, or Restart from the menu next to Deploy) and delete `broken-<date>` once it works.
The copy can also be read without Soroi Deploy: `aws s3 cp` the key, then
`gpg --decrypt copy.tar.gpg | tar -x --numeric-owner -C <new folder>` with `OFFSITE_BACKUP_PASSPHRASE`.

## 6. Copy files into a persistent folder

The folder is a Docker volume named `dokkr-data-<app slug>` on the app server. After the first deploy:

```bash
scp root@<old box IP>:/root/home-dashboard/data/board.json .
scp board.json root@<app server IP>:/tmp/
ssh root@<app server IP> 'docker cp /tmp/board.json $(docker ps -qf label=dokkr.app=<app slug>):/app/data/board.json'
```

Then restart the app from its page (the menu next to Deploy).

## 7. Day to day

- Push to `main` → Soroi Deploy builds on the app server and swaps with no downtime. A failed health check keeps
  the old version running.
- Roll back from the app's Deploys tab.
- Env changes take effect with the next deploy.
- Logs: the app's Deploys tab shows build and start logs. Runtime logs on the app server:
  `docker logs -f $(docker ps -qf label=dokkr.app=<app slug>)`.
- Soroi Deploy itself: `pm2 logs dokkr` on the server it runs on (section 8).

## 8. Connect an AI agent (MCP)

Agents connect to Soroi MCP, one server for all Soroi apps, at `https://account.soroi.dev/mcp`:
`claude mcp add --transport http --scope user soroi https://account.soroi.dev/mcp`. Soroi Account is the OAuth server.
Its AI agents page (`https://account.soroi.dev/agents`, linked from Deploy's Settings) shows the setup and
sets what agents may do per workspace and app: off, read or write. Deploy has no OAuth server, consent page
or Agents page of its own. Account forwards each tool call to Deploy's `/mcp` with a short relay token signed
with `DEPLOY_RELAY_SECRET`, which only Account and Deploy hold:

- Read: servers, apps, plans and the audit log.
- Write: free changes run at once. Paid, destructive and sensitive changes (for example a replaced variable or DNS
  record) wait in Approvals, as the workspace's approval level in Settings says (All, All + 2FA; default
  All + 2FA). An agent can never approve a
  plan.

Revoking an agent in Account stops it at once.

## Not done in this MVP

- Workers without a web page (deals.kaarel.dev).
