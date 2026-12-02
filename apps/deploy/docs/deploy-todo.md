# Move the apps to Soroi Deploy: copy-paste todo

Run the blocks top to bottom. Each block says where it runs:

- **[local]** your machine, in a normal terminal.
- **[old box]** the old pm2 box that still runs the apps. Open it with `ssh kaarel-hetzner`.
- **[dokkr]** the app server that runs Soroi Deploy and the moved apps: `ssh root@135.181.27.165`.
- **[browser]** a web page. Nothing to paste into a terminal.

`<...>` marks the few values you type yourself. Background and the reasons behind each step are in
`docs/mvp.md` (section numbers in brackets).

Done already: Soroi Deploy runs at https://dokkr.kaarel.dev on the app server `ubuntu-4gb-hel1-1` (CX23,
`135.181.27.165`), with the GitHub App, the locked backup bucket and automatic deploys of Soroi Deploy itself
(`docs/mvp.md` sections 1 and 2).

## 1. Terminal setup

**[local]** Keep these set in the terminal for the steps below:

```bash
APP_SERVER=135.181.27.165
OLD_BOX=kaarel-hetzner
ssh root@$APP_SERVER 'systemctl is-active dokkr-agent caddy docker'
```

Must print `active` three times.

---

## 2. Test app on a throwaway subdomain

Moves nothing live. Uses the models.kaarel.dev repo under the name `test-models.kaarel.dev`.

**[local]** Print the old app's env, to paste below:

```bash
ssh $OLD_BOX cat /root/models.kaarel.dev/.env 2>/dev/null || echo "(no .env)"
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

- **[local]** push any small commit to `kaareloun/models.kaarel.dev`. Soroi Deploy must deploy it by itself.
- **[browser]** Deploys tab: Roll back to the previous deploy, then deploy the newest again.

**Database test** (before moving rehviekspress). **[browser]** On the test app: Database → Add Postgres. The
plan must say "Copy the database every night, encrypted, to the locked backup bucket". Within 15 minutes,
Databases → the server's Postgres shows "Locked copies: Copied".

**[local]** Restore drill: download, decrypt and restore into a scratch database (keys: `OFFSITE_*` in Soroi Deploy's `.env`):

```bash
export AWS_ACCESS_KEY_ID=<access key> AWS_SECRET_ACCESS_KEY=<secret key>
E=https://fsn1.your-objectstorage.com B=kaarel-dokkr-backups
KEY=$(aws --endpoint-url $E s3 ls --recursive s3://$B/postgres/ | sort | tail -1 | awk '{print $4}')
aws --endpoint-url $E s3 cp "s3://$B/$KEY" /tmp/drill.dump.gpg
gpg --decrypt --output /tmp/drill.dump /tmp/drill.dump.gpg     # asks for OFFSITE_BACKUP_PASSPHRASE
createdb dokkr_drill && pg_restore --no-owner --dbname dokkr_drill /tmp/drill.dump && psql dokkr_drill -c '\dt'
dropdb dokkr_drill; rm -f /tmp/drill.dump /tmp/drill.dump.gpg
```

The restore must run without errors. Then clean up: in Soroi Deploy remove the test app's database (Database tab),
delete the app (Manage → Delete), and delete the `test-models` A record.

## 3. Move the live apps, one at a time [4]

| Old pm2 name        | Repo                           | Domain             | Old folder                 | Soroi Deploy settings                                  |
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

**[local]** Set the row's values (`SLUG` is the app name you give it in Soroi Deploy), then print its old env:

```bash
APP=<old pm2 name> DIR=<old folder> DOMAIN=<domain> REPO=<repo> SLUG=<app name in Soroi Deploy>
ssh $OLD_BOX "cat $DIR/.env 2>/dev/null || echo '(no .env)'"
```

**[browser]** Soroi Deploy → New app: name `$SLUG`, the repo, `main`, the app server. Settings: the table's column.
Environment → Paste a .env file (the output above). Deploy until _Live_.

**Files** (home.kaarel.dev and planner.kaarel.dev only), **[local]**, after the first deploy:

```bash
ssh $OLD_BOX "tar -C $DIR -czf - data" > /tmp/app-data.tgz
scp /tmp/app-data.tgz root@$APP_SERVER:/tmp/app-data.tgz && rm /tmp/app-data.tgz
ssh root@$APP_SERVER "C=\$(docker ps -q --filter label=dokkr.app=$SLUG | head -1) && \
  docker cp /tmp/app-data.tgz \$C:/tmp/ && docker exec \$C tar -C /app -xzf /tmp/app-data.tgz && rm /tmp/app-data.tgz"
```

Then restart the app in Soroi Deploy (the menu next to Deploy). If the container has no `tar`, use `docs/mvp.md`
section 6.

**[browser]** Soroi Deploy → the app → Domains → add the domain. At the DNS host: change the domain's A record from
the old box's IP to `135.181.27.165`. Delete any AAAA record for it.

**[local]** Wait for the switch:

```bash
until [ "$(dig +short $DOMAIN)" = "$APP_SERVER" ]; do sleep 30; done; echo "DNS ok"
sleep 300; curl -sI https://$DOMAIN | head -1
```

When the domain shows _Active_ in Soroi Deploy and the site works, wait one more day (old DNS answers expire), then
retire the old process:

**[old box]**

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

Two Soroi Deploy apps from `kaareloun/rehviekspress`:

| Setting         | rehviekspress.ee                        | rehvivordlus.ee                        |
| --------------- | --------------------------------------- | -------------------------------------- |
| Build command   | `pnpm build --filter=@acme/tanstack...` | `pnpm build --filter=@acme/listing...` |
| Start command   | `pnpm --filter @acme/tanstack start`    | `pnpm --filter @acme/listing start`    |
| Release command | `pnpm db:migrate`                       | none                                   |
| Memory          | 1024 MB or more                         | 1024 MB or more                        |

Do the database move at a quiet hour: bookings made on the old site after the dump are not copied.

**[browser]** rehviekspress.ee in Soroi Deploy: paste its `.env` **first**, then Database → Add Postgres (it replaces
`DATABASE_URL`). Note the role, database and password it shows once.

**[local]** Dump the old database:

```bash
ssh $OLD_BOX 'cd /root/rehviekspress.ee && pg_dump -Fc --no-owner --no-acl \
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

## 4. Afterwards

- Soroi Deploy makes a locked copy of every database each night. Look at the server's Postgres page now and then.
- Later (Claude): switch to dokkr.dev, a "restore this copy" button, support for apps without a web page
  (deals.kaarel.dev), fix the flaky `bundle.db.test.ts` CI test.

## If something breaks

- Soroi Deploy does not start after a deploy: **[dokkr]** `pm2 logs dokkr --lines 100`. Roll back:

  ```bash
  cd /root/dokkr && mv .output .output-bad && mv .output-prev .output && pm2 reload dokkr
  ```

- An app breaks after its A record switch: point the record back to the old box's IP. The old pm2 process
  runs until you retire it in step 3.
- Forgot the Soroi Deploy password: **[dokkr]**

  ```bash
  cd /root/dokkr && . ~/.nvm/nvm.sh && nvm use >/dev/null && corepack pnpm owner:set kaareloun@gmail.com "Kaarel"
  ```
