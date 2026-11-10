# Deploy Dokkr to dokkr.kaarel.dev: copy-paste todo

Run the blocks top to bottom. Each block says where it runs:

- **[local]** your machine, in a normal terminal.
- **[server]** the old box. Open it with `ssh root@157.180.94.129` and keep that terminal open.
- **[browser]** a web page. Nothing to paste into a terminal.

`<...>` marks the few values you type yourself. Background and the reasons behind each step are in
`docs/mvp.md` (section numbers in brackets).

Done already: the private repo `kaareloun/dokkr` exists and `main` is the MVP.

---

## 0. Pre-flight

**[server]** Room for one more Node app and its builds, port 3009 free, Postgres running:

```bash
free -h                      # want 1.5 GB "available" or more
df -h /                      # want 5 GB free or more
ss -ltnp | grep ':3009 ' || echo "port 3009 is free"
systemctl is-active postgresql || apt install -y postgresql
command -v gpg pg_dump nginx certbot pm2
```

All five names in the last line must print a path.

## 1. DNS for dokkr.kaarel.dev [1.1]

**[browser]** At the DNS host of kaarel.dev, add an A record: name `dokkr`, value `157.180.94.129`.

**[local]** Wait until it resolves:

```bash
until [ "$(dig +short dokkr.kaarel.dev)" = "157.180.94.129" ]; do sleep 20; done; echo "DNS ok"
```

## 2. Clone Dokkr on the box [1.2]

**[server]**

```bash
ssh-keygen -t ed25519 -f ~/.ssh/github-deploy-dokkr -N "" -C "dokkr deploy key"
cat ~/.ssh/github-deploy-dokkr.pub
```

**[browser]** https://github.com/kaareloun/dokkr/settings/keys/new: title `hetzner box`, paste the printed key,
leave "Allow write access" off, Add key. (Not `gh repo deploy-key add`: keys it adds vanish when the gh login
token is revoked.)

**[server]**

```bash
cd /root
GIT_SSH_COMMAND="ssh -i ~/.ssh/github-deploy-dokkr -o StrictHostKeyChecking=accept-new -F /dev/null" \
  git clone git@github.com:kaareloun/dokkr.git
cd /root/dokkr && git config core.sshCommand "ssh -i ~/.ssh/github-deploy-dokkr -F /dev/null"
git log --oneline -1
```

## 3. Database and .env [1.3, 1.4]

**[server]** Creates the database and writes `.env` with fresh secrets:

```bash
cd /root/dokkr
DB_PASS=$(openssl rand -hex 24)
sudo -u postgres psql -c "CREATE ROLE dokkr LOGIN PASSWORD '$DB_PASS';"
sudo -u postgres psql -c "CREATE DATABASE dokkr OWNER dokkr;"
umask 077
cat > .env <<EOF
APP_ENV=production
VITE_APP_ENV=production
BASE_URL=https://dokkr.kaarel.dev
POSTGRES_URL=postgres://dokkr:$DB_PASS@localhost:5432/dokkr
AUTH_SECRET=$(openssl rand -base64 48 | tr -d '\n')
ENCRYPTION_KEYS=v1:$(openssl rand -base64 32)
ORBIT_MARKUP_PCT=0
GITHUB_WEBHOOK_SECRET=$(openssl rand -hex 32)
EOF
grep '^ENCRYPTION_KEYS=' .env
```

**Save the printed `ENCRYPTION_KEYS` line in your password manager now.** Without it the Hetzner token and
every app's env values are lost.

## 4. First deploy [1.5]

**[server]** Takes a few minutes. Installs Node 22 with nvm for Dokkr only; the other apps keep their Node.

```bash
cd /root/dokkr && bash ops/mvp/deploy.sh
```

It must end with `Dokkr is up: {"status":"ok",...}`.

## 5. nginx and certificate [1.6]

**[server]**

```bash
cat > /etc/nginx/sites-available/dokkr.kaarel.dev <<'EOF'
server {
    listen 80;
    server_name dokkr.kaarel.dev;
    access_log off;
    client_max_body_size 10m;

    location / {
        proxy_pass http://127.0.0.1:3009;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_read_timeout 1h;
    }
}
EOF
ln -sf /etc/nginx/sites-available/dokkr.kaarel.dev /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
certbot --nginx -d dokkr.kaarel.dev
nginx -t && systemctl reload nginx
grep -nE 'listen 443|access_log off|X-Forwarded-For' /etc/nginx/sites-available/dokkr.kaarel.dev
curl -s https://dokkr.kaarel.dev/api/health; echo
```

The `grep` must show the 443 block, `access_log off` and `X-Forwarded-For $remote_addr`. The `curl` must print
`{"status":"ok",...}`.

## 6. Owner account and Hetzner project [1.7]

**[browser]** Hetzner Console → New project, name `apps` (empty, not the old box's project) → Security → API
tokens → Generate, **Read & Write**. Copy the token.

**[server]**

```bash
cd /root/dokkr && . ~/.nvm/nvm.sh && nvm use >/dev/null && export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
corepack pnpm owner:set kaareloun@gmail.com "Kaarel"   # asks for a password, 10+ characters
corepack pnpm hetzner:add-project apps                 # asks for the token from above
```

**[browser]** Check:

- https://dokkr.kaarel.dev/sign-in: sign in. Home shows "0 servers in orbit".
- https://dokkr.kaarel.dev/sign-up and https://dokkr.kaarel.dev/billing: both "not found".

## 7. Locked backup bucket [1.9]

Before any database. Dokkr refuses to create one until this is done.

**[browser]** Hetzner Console, in the `apps` project:

1. Object Storage → Create bucket: location **fsn1**, name `kaarel-dokkr-backups`, private, **Object Lock on**.
   Object Lock cannot be turned on later.
2. Security → S3 credentials → Generate. Copy the access key and the secret key.

**[local]** 30-day COMPLIANCE lock, delete after that, and check it:

```bash
command -v aws || sudo pacman -S --needed aws-cli-v2
read -rp "S3 access key: " AWS_ACCESS_KEY_ID; read -rsp "S3 secret key: " AWS_SECRET_ACCESS_KEY; echo
export AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY
E=https://fsn1.your-objectstorage.com B=kaarel-dokkr-backups
aws --endpoint-url $E s3api put-object-lock-configuration --bucket $B --object-lock-configuration \
  '{"ObjectLockEnabled":"Enabled","Rule":{"DefaultRetention":{"Mode":"COMPLIANCE","Days":30}}}'
aws --endpoint-url $E s3api put-bucket-lifecycle-configuration --bucket $B --lifecycle-configuration \
  '{"Rules":[{"ID":"expire","Status":"Enabled","Filter":{"Prefix":""},"Expiration":{"Days":31},"NoncurrentVersionExpiration":{"NoncurrentDays":1}}]}'
aws --endpoint-url $E s3api get-object-lock-configuration --bucket $B
```

The last command must show `"Mode": "COMPLIANCE"` and `"Days": 30`. Keep this terminal open: steps 7 and 11
use it again.

**[server]** Give Dokkr the bucket and a passphrase, then deploy:

```bash
cd /root/dokkr
read -rp "S3 access key: " AK; read -rsp "S3 secret key: " SK; echo
cat >> .env <<EOF
OFFSITE_S3_ENDPOINT=https://fsn1.your-objectstorage.com
OFFSITE_S3_REGION=fsn1
OFFSITE_S3_BUCKET=kaarel-dokkr-backups
OFFSITE_S3_ACCESS_KEY=$AK
OFFSITE_S3_SECRET_KEY=$SK
OFFSITE_BACKUP_PASSPHRASE=$(openssl rand -base64 32)
EOF
unset AK SK
grep '^OFFSITE_BACKUP_PASSPHRASE=' .env
bash ops/mvp/deploy.sh
```

**Save the printed passphrase in your password manager.** Without it no copy can ever be read.

**[local]** Within 15 minutes Dokkr's own database is in the bucket, and the lock holds:

```bash
aws --endpoint-url $E s3 ls --recursive s3://$B/dokkr/
read -r KEY VID <<<"$(aws --endpoint-url $E s3api list-object-versions --bucket $B --prefix dokkr/ \
  --query 'Versions[0].[Key,VersionId]' --output text)"
aws --endpoint-url $E s3api delete-object --bucket $B --key "$KEY" --version-id "$VID" \
  && echo "NOT LOCKED: stop and check the bucket" || echo "lock holds"
```

The `ls` must list one `dokkr/<date>.dump.gpg`. The last line must say `lock holds`.

## 8. GitHub App [2]

**[local]** Print the webhook secret for the form:

```bash
ssh root@157.180.94.129 "grep '^GITHUB_WEBHOOK_SECRET=' /root/dokkr/.env | cut -d= -f2"
```

**[browser]** github.com → Settings → Developer settings → GitHub Apps → New GitHub App:

| Field                                          | Value                                                                      |
| ---------------------------------------------- | -------------------------------------------------------------------------- |
| Name                                           | `Kaarel Dokkr`                                                             |
| Homepage URL                                   | `https://dokkr.kaarel.dev`                                                 |
| Callback URL                                   | `https://dokkr.kaarel.dev/api/git/github/setup`                            |
| Request user authorization during installation | on                                                                         |
| Setup URL                                      | `https://dokkr.kaarel.dev/api/git/github/setup`, "Redirect on update" on   |
| Webhook URL                                    | `https://dokkr.kaarel.dev/api/webhooks/github`                             |
| Webhook secret                                 | the value printed above                                                    |
| Repository permissions                         | Contents: Read-only. Metadata: Read-only. Commit statuses: Read and write. |
| Subscribe to events                            | Push                                                                       |
| Where can it be installed                      | Only on this account                                                       |

After "Create", note the **App ID**, the **Client ID** and the **slug** (the end of the app's public URL, e.g.
`kaarel-dokkr`). Generate a **client secret** and copy it. Generate a **private key**: a `.pem` file downloads.

**[local]** Copy the key to the box and delete the local copy:

```bash
scp ~/Downloads/kaarel-dokkr.*.private-key.pem root@157.180.94.129:/root/github-app.pem \
  && rm ~/Downloads/kaarel-dokkr.*.private-key.pem
```

**[server]**

```bash
cd /root/dokkr
read -rp "App ID: " ID; read -rp "App slug: " SLUG; read -rp "Client ID: " CID; read -rsp "Client secret: " CSEC; echo
PEM=$(awk '{printf "%s\\n", $0}' /root/github-app.pem)
cat >> .env <<EOF
GITHUB_APP_ID=$ID
GITHUB_APP_SLUG=$SLUG
GITHUB_APP_CLIENT_ID=$CID
GITHUB_APP_CLIENT_SECRET=$CSEC
EOF
printf 'GITHUB_APP_PRIVATE_KEY="%s"\n' "$PEM" >> .env
unset PEM CSEC
shred -u /root/github-app.pem
bash ops/mvp/deploy.sh
```

**[browser]** https://dokkr.kaarel.dev/apps/new → Connect GitHub → install the app on the repos you will move:
kaarel.dev, models.kaarel.dev, disc.kaarel.dev, home-dashboard, planner.kaarel.dev, rehviekspress. The repo
list must show them.

## 9. Automatic deploys of Dokkr itself [1.8]

**[local]**

```bash
gh secret set HOST -R kaareloun/dokkr --body "157.180.94.129"
gh secret set USER -R kaareloun/dokkr --body "root"
gh secret set SSH_KEY -R kaareloun/dokkr < ~/.ssh/hetzner
gh secret set HOST_FINGERPRINT -R kaareloun/dokkr --body \
  "$(ssh root@157.180.94.129 "ssh-keygen -l -f /etc/ssh/ssh_host_ed25519_key.pub | cut -d' ' -f2")"
gh workflow run deploy.yml -R kaareloun/dokkr && sleep 10 && gh run watch -R kaareloun/dokkr --exit-status \
  "$(gh run list -R kaareloun/dokkr --workflow deploy.yml --limit 1 --json databaseId -q '.[0].databaseId')"
```

The run must end green. From now on every push to `main` deploys Dokkr.

## 10. App server [3]

**[browser]** https://dokkr.kaarel.dev/servers/new: location fsn1, **CX33**, Ubuntu 24.04, Add SSH key (paste
the output of `cat ~/.ssh/hetzner.pub` from your machine), **Daily backups on**. The plan must say "Set it up as
an app server". Launch.

Wait until the server page shows the agent as ready and "Apps on this server (0)". Note its IPv4.

**[local]**

```bash
APP_SERVER=<app server IPv4>
ssh root@$APP_SERVER 'systemctl is-active orbit-agent caddy docker && docker ps'
```

Must print `active` three times. Keep `APP_SERVER` set in this terminal for steps 11 and 12.

## 11. Test app on a throwaway subdomain

Moves nothing live. Uses the models.kaarel.dev repo under the name `test-models.kaarel.dev`.

**[local]** Print the old app's env, to paste below:

```bash
ssh root@157.180.94.129 cat /root/models.kaarel.dev/.env 2>/dev/null || echo "(no .env)"
```

**[browser]** https://dokkr.kaarel.dev/apps/new: name `test-models`, repo `kaareloun/models.kaarel.dev`, branch
`main`, the app server. Create. Then on the app page:

1. Environment → Paste a .env file: the output above (skip if it printed `(no .env)`).
2. Deploys: deploy again if the first one ran before the env was there. It must end _Live_.
3. Domains → add `test-models.kaarel.dev`.

**[browser]** At the DNS host of kaarel.dev: A record `test-models` → the app server's IPv4.

**[local]** About 5 minutes after DNS resolves, HTTPS works:

```bash
until [ "$(dig +short test-models.kaarel.dev)" = "$APP_SERVER" ]; do sleep 20; done; echo "DNS ok"
sleep 300; curl -sI https://test-models.kaarel.dev | head -1
```

Must print `HTTP/2 200` (or a redirect). Then:

- **[local]** push any small commit to `kaareloun/models.kaarel.dev`. Dokkr must deploy it by itself.
- **[browser]** Deploys tab: Roll back to the previous deploy, then deploy the newest again.

**Database test** (before moving rehviekspress). **[browser]** On the test app: Database → Add Postgres. The
plan must say "Copy the database every night, encrypted, to the locked backup bucket". Within 15 minutes,
Databases → the server's Postgres shows "Locked copies: Copied".

**[local]** Restore drill: download, decrypt and restore into a scratch database (the terminal from step 7):

```bash
KEY=$(aws --endpoint-url $E s3 ls --recursive s3://$B/postgres/ | sort | tail -1 | awk '{print $4}')
aws --endpoint-url $E s3 cp "s3://$B/$KEY" /tmp/drill.dump.gpg
gpg --decrypt --output /tmp/drill.dump /tmp/drill.dump.gpg     # asks for OFFSITE_BACKUP_PASSPHRASE
createdb dokkr_drill && pg_restore --no-owner --dbname dokkr_drill /tmp/drill.dump && psql dokkr_drill -c '\dt'
dropdb dokkr_drill; rm -f /tmp/drill.dump /tmp/drill.dump.gpg
```

The restore must run without errors. Then clean up: in Dokkr remove the test app's database (Database tab),
delete the app (Manage → Delete), and delete the `test-models` A record.

## 12. Move the live apps, one at a time [4]

| Old pm2 name        | Repo                           | Domain             | Old folder                 | Dokkr settings                                         |
| ------------------- | ------------------------------ | ------------------ | -------------------------- | ------------------------------------------------------ |
| `kaarel.dev`        | `kaareloun/kaarel.dev`         | kaarel.dev         | `/root/kaarel.dev`         | none                                                   |
| `models.kaarel.dev` | `kaareloun/models.kaarel.dev`  | models.kaarel.dev  | `/root/models.kaarel.dev`  | none                                                   |
| `disc.kaarel.dev`   | `kaareloun/disc.kaarel.dev`    | disc.kaarel.dev    | `/root/disc.kaarel.dev`    | none                                                   |
| `home-dashboard`    | `kaareloun/home-dashboard`     | home.kaarel.dev    | `/root/home-dashboard`     | Persistent folder `/app/data`, env `TZ=Europe/Tallinn` |
| `planner`           | `kaareloun/planner.kaarel.dev` | planner.kaarel.dev | `/root/planner.kaarel.dev` | Persistent folder `/app/data`                          |
| `rehviekspress.ee`  | `kaareloun/rehviekspress`      | rehviekspress.ee   | `/root/rehviekspress.ee`   | see "rehviekspress" below                              |
| `rehvivordlus.ee`   | `kaareloun/rehviekspress`      | rehvivordlus.ee    | `/root/rehvivordlus.ee`    | see "rehviekspress" below                              |

Stays on pm2 for now: `deals.kaarel.dev` (no web page) and `leads.kaarel.dev` (docker-compose).

### For each app

**[local]** Set the row's values (`SLUG` is the app name you give it in Dokkr), then print its old env:

```bash
APP=<old pm2 name> DIR=<old folder> DOMAIN=<domain> REPO=<repo> SLUG=<app name in Dokkr>
ssh root@157.180.94.129 "cat $DIR/.env 2>/dev/null || echo '(no .env)'"
```

**[browser]** Dokkr → New app: name `$SLUG`, the repo, `main`, the app server. Settings: the table's column.
Environment → Paste a .env file (the output above). Deploy until _Live_.

**Files** (home.kaarel.dev and planner.kaarel.dev only), **[local]**, after the first deploy:

```bash
ssh root@157.180.94.129 "tar -C $DIR -czf - data" > /tmp/app-data.tgz
scp /tmp/app-data.tgz root@$APP_SERVER:/tmp/app-data.tgz && rm /tmp/app-data.tgz
ssh root@$APP_SERVER "C=\$(docker ps -q --filter label=orbit.app=$SLUG | head -1) && \
  docker cp /tmp/app-data.tgz \$C:/tmp/ && docker exec \$C tar -C /app -xzf /tmp/app-data.tgz && rm /tmp/app-data.tgz"
```

Then restart the app in Dokkr (the menu next to Deploy). If the container has no `tar`, use `docs/mvp.md`
section 6.

**[browser]** Dokkr → the app → Domains → add the domain. At the DNS host: change the domain's A record from
`157.180.94.129` to the app server's IPv4. Delete any AAAA record for it.

**[local]** Wait for the switch:

```bash
until [ "$(dig +short $DOMAIN)" = "$APP_SERVER" ]; do sleep 30; done; echo "DNS ok"
sleep 300; curl -sI https://$DOMAIN | head -1
```

When the domain shows _Active_ in Dokkr and the site works, wait one more day (old DNS answers expire), then
retire the old process:

**[server]**

```bash
APP=<old pm2 name> DOMAIN=<domain>
pm2 delete "$APP" && pm2 save
mkdir -p /root/nginx-retired
SITE=$(grep -lE "server_name[^;]*\b$DOMAIN\b" /etc/nginx/sites-enabled/* | head -1)
[ -n "$SITE" ] && mv "$SITE" /root/nginx-retired/ && nginx -t && systemctl reload nginx
```

**[local]** Stop the old GitHub deploy, so pushes no longer touch the old box:

```bash
gh workflow disable deploy.yml -R "$REPO"     # for rehvivordlus.ee: deploy-listing.yml
```

### rehviekspress

Two Dokkr apps from `kaareloun/rehviekspress`:

| Setting         | rehviekspress.ee                        | rehvivordlus.ee                        |
| --------------- | --------------------------------------- | -------------------------------------- |
| Build command   | `pnpm build --filter=@acme/tanstack...` | `pnpm build --filter=@acme/listing...` |
| Start command   | `pnpm --filter @acme/tanstack start`    | `pnpm --filter @acme/listing start`    |
| Release command | `pnpm db:migrate`                       | none                                   |
| Memory          | 1024 MB or more                         | 1024 MB or more                        |

Do the database move at a quiet hour: bookings made on the old site after the dump are not copied.

**[browser]** rehviekspress.ee in Dokkr: paste its `.env` **first**, then Database → Add Postgres (it replaces
`DATABASE_URL`). Note the role, database and password it shows once.

**[local]** Dump the old database:

```bash
ssh root@157.180.94.129 'cd /root/rehviekspress.ee && pg_dump -Fc --no-owner --no-acl \
  "$(grep -E "^DATABASE_URL=" .env | cut -d= -f2- | tr -d "\"")"' > /tmp/rehviekspress.dump
ls -lh /tmp/rehviekspress.dump
```

**[local]** In a second terminal, open the tunnel. Copy the exact `ssh -N -L 15432:...` command from the
Database tab and leave it running.

**[local]** Back in the first terminal:

```bash
pg_restore --no-owner --no-acl \
  --dbname "postgresql://<role>:<password>@localhost:15432/<database>" /tmp/rehviekspress.dump
rm /tmp/rehviekspress.dump
```

Then deploy rehviekspress.ee, and switch its A record as in "For each app".

## 13. Afterwards

- Dokkr makes a locked copy of every database each night. Look at the server's Postgres page now and then.
- Later (Claude): switch to dokkr.dev, a "restore this copy" button, support for apps without a web page
  (deals.kaarel.dev), fix the flaky `bundle.db.test.ts` CI test.

## If something breaks

- Dokkr does not start after a deploy: **[server]** `pm2 logs dokkr --lines 100`. Roll back:

  ```bash
  cd /root/dokkr && mv .output .output-bad && mv .output-prev .output && pm2 reload dokkr
  ```

- An app breaks after its A record switch: point the record back to `157.180.94.129`. The old pm2 process runs
  until you retire it in step 12.
- Forgot the Dokkr password: **[server]**

  ```bash
  cd /root/dokkr && . ~/.nvm/nvm.sh && nvm use >/dev/null && corepack pnpm owner:set kaareloun@gmail.com "Kaarel"
  ```
