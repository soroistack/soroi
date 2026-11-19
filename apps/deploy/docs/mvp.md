# Dokkr MVP: replace the pm2 box

This branch strips Dokkr down to what replaces the current hosting: one owner, your own Hetzner token, app
servers, apps from GitHub with env vars and a persistent folder, a Postgres database per app, and domains that
stay at your registrar (veebimajutus today). No billing, no sign-up, no MCP, no assistant, no domain buying.

## How it fits together

```
                 your DNS host (veebimajutus): A records
                              │
        ┌─────────────────────┴───────────────────────┐
        ▼                                             ▼
 Old box 157.180.94.129 (stays)               New app server (Dokkr makes it)
 nginx + certbot + pm2                         Caddy (automatic HTTPS) + Docker
  ├─ dokkr.kaarel.dev → :3009 Dokkr ◄──polls── Dokkr agent
  └─ the old apps, until each one moves        ├─ models, kaarel.dev, disc, home, planner …
                                               └─ orbit-postgres (one database per app)
        ▲
 GitHub push ──webhook──► Dokkr ──► agent builds on the app server ──► zero-downtime swap
```

- Dokkr itself runs on the old box like the other apps: a clone in `/root/dokkr`, pm2 app `dokkr` on port
  3009, nginx and certbot in front. It needs Node 22. The deploy script installs it with nvm and leaves the
  box's default Node for the other apps.
- Dokkr creates the new app server through the Hetzner API. Apps move there one at a time. When the old box
  runs only Dokkr, you can shrink it.

The product name is Dokkr. Internal names still say `orbit`: the agent binary, Docker labels (`orbit.app`),
the `orbit` Docker network, `orbit-postgres`, `orbit-data-<app>` volumes and env names like `ORBIT_MARKUP_PCT`.
App servers and the agent protocol depend on them, so they stay.

Moving to `dokkr.dev` later (not bought yet): buy it, add its A record, then change `BASE_URL`, the nginx
`server_name`, run certbot for it, and update the four GitHub App URLs. App servers keep the address they were
set up with (`/etc/orbit/agent.json`), so keep `dokkr.kaarel.dev` in nginx's `server_name` as well.

## What was cut

| Kept                                                                    | Cut                                                                 |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Home (orbit map, recent deploys), Apps, Servers, Databases, Domains     | Billing, Stripe, spend caps, card checks, the unpaid power-off job  |
| SSH keys, Firewalls (under Advanced), Audit log, Settings               | Sign-up, MCP and OAuth, AI assistant, superadmin UI                 |
| GitHub App deploys, env vars, release command, rollbacks, deploy logs   | Domain buying (Porkbun, INWX), Hetzner DNS zones UI, GitLab         |
| Shared Postgres per app server, one database and `DATABASE_URL` per app | Managed database servers, load balancers, certificates, volumes UI, |
| Persistent folder per app (new)                                         | networks, IPs, placement groups, snapshots, Storage Boxes UI        |
| Paste a `.env` file into an app (new)                                   |                                                                     |
| Landing page at `/` for signed-out visitors                             |                                                                     |

The cut features' server code is still in the repository. Only their pages, menu items and background jobs
are gone, so they are easy to bring back.

## 1. Dokkr on the old box

### 1.1 DNS

Dokkr starts on a kaarel.dev subdomain for testing. At the DNS host of kaarel.dev, add
`dokkr A 157.180.94.129`. Wait until `dig +short dokkr.kaarel.dev` returns the
IP.

### 1.2 Repository and deploy key

The code lives in the private repository `kaareloun/dokkr` (`~/Code/dokkr` on your machine, `main` branch).

On the box, make a deploy key and clone (same steps as home-dashboard):

```bash
ssh root@157.180.94.129
ssh-keygen -t ed25519 -f ~/.ssh/github-deploy-dokkr -N ""
cat ~/.ssh/github-deploy-dokkr.pub     # GitHub → kaareloun/dokkr → Settings → Deploy keys (read-only)
cd /root
GIT_SSH_COMMAND="ssh -i ~/.ssh/github-deploy-dokkr -F /dev/null" git clone git@github.com:kaareloun/dokkr.git
cd dokkr && git config core.sshCommand "ssh -i ~/.ssh/github-deploy-dokkr -F /dev/null"
```

### 1.3 Database for Dokkr

If Postgres runs on the box (`systemctl status postgresql`):

```bash
sudo -u postgres psql -c "CREATE ROLE dokkr LOGIN PASSWORD '$(openssl rand -hex 24)';"   # note the password
sudo -u postgres psql -c "CREATE DATABASE dokkr OWNER dokkr;"
```

If it does not, install it first: `apt install -y postgresql`.

### 1.4 `.env`

Create `/root/dokkr/.env` (mode 600, never commit it):

```bash
APP_ENV=production
VITE_APP_ENV=production
BASE_URL=https://dokkr.kaarel.dev
POSTGRES_URL=postgres://dokkr:<password>@localhost:5432/dokkr
AUTH_SECRET=<openssl rand -base64 48>
ENCRYPTION_KEYS=v1:<openssl rand -base64 32>
# Prices in the UI are Hetzner's own. Hetzner bills you directly.
ORBIT_MARKUP_PCT=0

# GitHub App (section 2)
GITHUB_APP_ID=
GITHUB_APP_SLUG=
GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----\n"
GITHUB_WEBHOOK_SECRET=<openssl rand -hex 32>
GITHUB_APP_CLIENT_ID=
GITHUB_APP_CLIENT_SECRET=
```

Keep `ENCRYPTION_KEYS` safe: it encrypts the Hetzner token and every app's env values. Without it they are lost.

Optional: `RESEND_API_KEY` for password-reset emails. Without it Dokkr logs only the email subject, and you
reset the password with `pnpm owner:set` (1.7).

### 1.5 First deploy by hand

```bash
cd /root/dokkr
bash ops/mvp/deploy.sh     # nvm Node 22, pnpm via corepack, build, agent, migrate, pm2 start, health check
pm2 save
```

The first build takes a few minutes. It ends with `Dokkr is up: {"status":"ok",...}`.

### 1.6 nginx and certificate

`/etc/nginx/sites-available/dokkr.kaarel.dev`:

```nginx
server {
    listen 80;
    server_name dokkr.kaarel.dev;

    # URLs carry one-time tokens (password reset, GitHub setup). Access logs would store them.
    access_log off;
    client_max_body_size 10m;

    location / {
        proxy_pass http://127.0.0.1:3009;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        # Dokkr trusts the first X-Forwarded-For entry for rate limits. Replace it; never append to it.
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection "";
        # Live deploy logs and metrics stream as server-sent events. The agent long-polls for 25 s.
        proxy_buffering off;
        proxy_read_timeout 1h;
    }
}
```

```bash
ln -s /etc/nginx/sites-available/dokkr.kaarel.dev /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
certbot --nginx -d dokkr.kaarel.dev
nginx -t && systemctl reload nginx
curl -s https://dokkr.kaarel.dev/api/health    # {"status":"ok",...}
```

After certbot, check that the `listen 443` block still has `access_log off;` and `X-Forwarded-For $remote_addr`.

### 1.7 Owner account and Hetzner token

Sign-up is off. These two scripts are the way in:

```bash
cd /root/dokkr
corepack pnpm owner:set kaareloun@gmail.com "Kaarel"   # asks for a password (10+ characters)
corepack pnpm hetzner:add-project apps                 # asks for a Hetzner API token
```

Make the token in the Hetzner Console → your project → Security → API tokens → Read & Write. Use a new,
empty project (for example "apps"), so Dokkr never sees the old box. `owner:set` also resets a forgotten
password. Then sign in at https://dokkr.kaarel.dev/sign-in.

### 1.8 Automatic deploys of Dokkr

```bash
gh secret set HOST -R kaareloun/dokkr --body "157.180.94.129"
gh secret set USER -R kaareloun/dokkr --body "root"
gh secret set SSH_KEY -R kaareloun/dokkr < ~/.ssh/hetzner
# Pins the box's host key. On the box: ssh-keygen -l -f /etc/ssh/ssh_host_ed25519_key.pub | cut -d' ' -f2
gh secret set HOST_FINGERPRINT -R kaareloun/dokkr --body "SHA256:..."
```

From then on every push to `main` runs `.github/workflows/deploy.yml`, which runs `ops/mvp/deploy.sh`.
If a deploy breaks Dokkr, `.output-prev` holds the last build: `mv .output .output-bad && mv .output-prev .output && pm2 reload dokkr`.

### 1.9 Locked backup bucket (before any database)

Every night Dokkr copies each app database and its own database, encrypted with gpg, to a Hetzner Object
Storage bucket with Object Lock in COMPLIANCE mode. Each copy is kept 30 days, and nobody can delete or change
it sooner: not Dokkr, not someone who takes over the old box or an app server, not you. App servers never get
the storage key: Dokkr gives them one-time upload links. Dokkr refuses to add a database until this is set up.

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

4. Add to `/root/dokkr/.env`, then deploy again (`bash ops/mvp/deploy.sh`):

```bash
OFFSITE_S3_ENDPOINT=https://fsn1.your-objectstorage.com
OFFSITE_S3_REGION=fsn1
OFFSITE_S3_BUCKET=kaarel-dokkr-backups
OFFSITE_S3_ACCESS_KEY=<access key>
OFFSITE_S3_SECRET_KEY=<secret key>
OFFSITE_BACKUP_PASSPHRASE=<openssl rand -base64 32>
```

5. Put `OFFSITE_BACKUP_PASSPHRASE` and `ENCRYPTION_KEYS` in your password manager. Without the passphrase no
   copy can be read; without `ENCRYPTION_KEYS` the env values in Dokkr's own copy cannot be read.

Copies start after 01:00 UTC each night (03:00 in Tallinn in winter). A new database gets its first copy within
15 minutes. Dokkr's own database is copied too, as `dokkr/<date>.dump.gpg`. The shared Postgres page shows the
last copy of each database and any error.

## 2. GitHub App

github.com → Settings → Developer settings → GitHub Apps → New GitHub App:

| Field                                          | Value                                                                                        |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Name                                           | e.g. `Kaarel Dokkr` (its slug goes to `GITHUB_APP_SLUG`)                                     |
| Homepage URL                                   | `https://dokkr.kaarel.dev`                                                                   |
| Callback URL                                   | `https://dokkr.kaarel.dev/api/git/github/setup`                                              |
| Request user authorization during installation | on                                                                                           |
| Setup URL                                      | `https://dokkr.kaarel.dev/api/git/github/setup`, "Redirect on update" on                     |
| Webhook                                        | active, URL `https://dokkr.kaarel.dev/api/webhooks/github`, secret = `GITHUB_WEBHOOK_SECRET` |
| Repository permissions                         | Contents: Read-only. Metadata: Read-only. Commit statuses: Read and write.                   |
| Subscribe to events                            | Push                                                                                         |
| Where can it be installed                      | Only on this account                                                                         |

Then copy: App ID → `GITHUB_APP_ID`, Client ID → `GITHUB_APP_CLIENT_ID`, a new client secret →
`GITHUB_APP_CLIENT_SECRET`, a new private key → `GITHUB_APP_PRIVATE_KEY` (one line, `\n` for line breaks, in
double quotes). Run `bash ops/mvp/deploy.sh` again (or push) so Dokkr reads the new `.env`.

In Dokkr: Apps → New app → Connect GitHub. Install the app on the repositories you want to deploy.

## 3. The app server

Dokkr → Servers → New server. Keep Ubuntu 24.04 and an x86 type: Dokkr then sets it up for apps (Docker,
Caddy with automatic HTTPS, the Dokkr agent, ports 80 and 443 open). Add your SSH key (`~/.ssh/hetzner.pub`)
so you can still log in as root.

Size: the old box runs about 8 apps. Start with **CX33** (4 vCPU, 8 GB). The wizard shows Hetzner's price.
Builds run on this server, and rehviekspress's turbo build is the heaviest. Resize later from the
server page; resizing needs the server off for a minute.

Turn on **Daily backups** in the wizard (Hetzner keeps 7 daily images of the whole server, +20% of the
server price). It is a second safety net next to the database backups, not a replacement: a restore brings
back the whole server as it was that night.

The server shows "Ready" when the agent has called home (a few minutes after launch).

## 4. Move one app

Do this per app. Start with a simple one (kaarel.dev or models.kaarel.dev), then the rest.

1. **New app** → pick the repository and `main` → pick the app server. Dokkr builds with the repo's
   `Dockerfile` if there is one, otherwise Railpack detects Node, Bun, pnpm and so on.
2. **Settings** before the first real deploy, if needed:
   - _Port_: Dokkr sets `PORT` itself and routes to it. The apps already read `PORT`, so the default 3000 works.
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
7. **Domains** → add `models.kaarel.dev` (DNS stays where it is). Dokkr shows the A record. At
   your DNS host, change the existing A record for that name from `157.180.94.129` to the new server's IP.
   Delete any AAAA record for the name. Dokkr checks every 5 minutes and turns on HTTPS by itself. The Domains
   page lists every domain with its status and the record to set.
8. When the domain shows _Active_, stop the old process: `pm2 delete <name> && pm2 save`. Remove its nginx
   site and run `nginx -t && systemctl reload nginx`. Remove the GitHub Actions deploy workflow from the app's
   repository (or its `HOST` secret), because Dokkr deploys on push now.

Tip: lower the TTL of the A record a day before the switch, so a mistake can be undone fast.

### Notes per app

| App                | Old port | What to set in Dokkr                                                                                                                                                                                              |
| ------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| models.kaarel.dev  | 3001     | Bun app. Start command `bun .output/server/index.mjs` if detection picks another one.                                                                                                                             |
| disc.kaarel.dev    | 3002     | Check its `pm2.config.cjs` for the start command and copy it to Settings.                                                                                                                                         |
| kaarel.dev         | 3005     | As above.                                                                                                                                                                                                         |
| home.kaarel.dev    | 3008     | Bun, `server.mjs`. Persistent folder `/app/data` (holds `board.json`). Env `TZ=Europe/Tallinn`. Copy `data/board.json` in (section 6). Update the MCP URL only if the domain changes.                             |
| planner.kaarel.dev | 3010     | Bun, `server.mjs`. Persistent folder `/app/data`. Copy `data/` in.                                                                                                                                                |
| rehviekspress.ee   | 3003     | pnpm + turbo monorepo. Build command `pnpm build --filter=@acme/tanstack...`, start command `pnpm --filter @acme/tanstack start`, release command `pnpm db:migrate`. Memory 1024 MB or more. Database: section 5. |
| rehvivordlus.ee    | 3006     | Second Dokkr app from the same repository: build `pnpm build --filter=@acme/listing...`, start `pnpm --filter @acme/listing start`.                                                                               |
| leads.kaarel.dev   | 3007     | Has a `docker-compose.yaml` and firecrawl on 3004. Leave it on the old box for now.                                                                                                                               |
| deals.kaarel.dev   | none     | A background worker with no web page and the `claude` CLI. Dokkr apps need an HTTP health check, so leave it on pm2 for now.                                                                                      |

## 5. Move a Postgres database

1. In Dokkr, app → **Database** → _Add Postgres_. The tab shows how to reach it through an SSH tunnel and the
   password, once.
2. Dump on the old box and restore through the tunnel from your machine:

```bash
ssh root@157.180.94.129 "pg_dump --no-owner --no-acl -Fc '<old DATABASE_URL>'" > app.dump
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

## 6. Copy files into a persistent folder

The folder is a Docker volume named `orbit-data-<app slug>` on the app server. After the first deploy:

```bash
scp root@157.180.94.129:/root/home-dashboard/data/board.json .
scp board.json root@<app server IP>:/tmp/
ssh root@<app server IP> 'docker cp /tmp/board.json $(docker ps -qf label=orbit.app=<app slug>):/app/data/board.json'
```

Then restart the app from its page (the menu next to Deploy).

## 7. Day to day

- Push to `main` → Dokkr builds on the app server and swaps with no downtime. A failed health check keeps
  the old version running.
- Roll back from the app's Deploys tab.
- Env changes take effect with the next deploy.
- Logs: the app's Deploys tab shows build and start logs. Runtime logs on the app server:
  `docker logs -f $(docker ps -qf label=orbit.app=<app slug>)`.
- Dokkr itself: `pm2 logs dokkr` on the old box.

## Not done in this MVP

- Workers without a web page (deals.kaarel.dev).
- Moving Dokkr itself off the old box.
