# Deploy Dokkr to dokkr.kaarel.dev: todo

Test setup first: Dokkr on the old box at `dokkr.kaarel.dev`, one new app server, one test app on a throwaway
subdomain. Live apps move only after that works. Commands are in `docs/mvp.md` (section numbers in brackets).

"You" = needs your accounts or the server. "Claude" = can be done from this repo.

## 0. Before you start

- [ ] You: check the old box has room for one more Node app and its builds:
      `free -h` (want 1.5 GB free), `df -h /` (want 5 GB free), `ss -ltnp | grep 3020` (must print nothing).
- [ ] You: check Postgres runs on the box: `systemctl status postgresql`. If not: `apt install -y postgresql`.
- [x] You: decide the GitHub repo name: `kaareloun/dokkr` (private).

## 1. Dokkr up on the old box

- [ ] You: DNS for kaarel.dev: add `dokkr A 157.180.94.129`. Check `dig +short dokkr.kaarel.dev`. [1.1]
- [x] You: create the private repo `kaareloun/dokkr` on GitHub.
- [x] You or Claude (with your go-ahead): push the branch as main:
      `git remote add origin git@github.com:kaareloun/dokkr.git && git push -u origin orbit-mvp:main`. [1.2]
- [ ] You: on the box, make the deploy key, add it to the repo (read-only), clone to `/root/dokkr`. [1.2]
- [ ] You: create the `dokkr` Postgres role and database. Note the password. [1.3]
- [ ] You: write `/root/dokkr/.env` (mode 600). Leave the `GITHUB_APP_*` lines empty for now.
      Back up `ENCRYPTION_KEYS` somewhere safe (password manager). [1.4]
- [ ] You: first deploy by hand: `cd /root/dokkr && bash ops/mvp/deploy.sh`. It must end with
      `Dokkr is up`. [1.5]
- [ ] You: nginx site + certbot for `dokkr.kaarel.dev`. After certbot, check the 443 block still has
      `access_log off;` and `X-Forwarded-For $remote_addr`. [1.6]
- [ ] Check: `curl -s https://dokkr.kaarel.dev/api/health` returns `{"status":"ok",...}`.

## 2. Owner and Hetzner

- [ ] You: Hetzner Console: create a new empty project (e.g. "apps"), then an API token (Read & Write).
- [ ] You: on the box: `corepack pnpm owner:set kaareloun@gmail.com "Kaarel"`. [1.7]
- [ ] You: on the box: `corepack pnpm hetzner:add-project apps` and paste the token. [1.7]
- [ ] Check: sign in at https://dokkr.kaarel.dev/sign-in. Home shows "0 servers in orbit".
- [ ] Check: https://dokkr.kaarel.dev/sign-up and https://dokkr.kaarel.dev/billing answer 404.

## 2b. Locked backup bucket (before any database) [1.9]

- [ ] You: Hetzner Console: create an Object Storage bucket with **Object Lock on**, and S3 credentials.
- [ ] You: set the default retention to COMPLIANCE, 30 days, and the lifecycle rule (AWS CLI commands in 1.9).
      `get-object-lock-configuration` must show COMPLIANCE and 30 days.
- [ ] You: add the six `OFFSITE_*` lines to `/root/dokkr/.env` and run `bash ops/mvp/deploy.sh`.
- [ ] You: save `OFFSITE_BACKUP_PASSPHRASE` and `ENCRYPTION_KEYS` in your password manager.
- [ ] Check: within 15 minutes, `aws ... s3 ls --recursive s3://<bucket>/dokkr/` lists tonight's Dokkr copy.
- [ ] Check: deleting that object fails (`aws ... s3api delete-object --bucket <bucket> --key <key> --version-id <id>`
      answers AccessDenied). That proves the lock.

## 3. GitHub App

- [ ] You: create the GitHub App with the URLs on `https://dokkr.kaarel.dev/...` and the permissions in [2].
- [ ] You: put App ID, slug, client ID, client secret, private key and webhook secret in `/root/dokkr/.env`.
- [ ] You: `bash ops/mvp/deploy.sh` again so Dokkr reads them.
- [ ] Check: Apps → New app → Connect GitHub shows your repositories after installing the app on them.

## 4. Automatic deploys of Dokkr itself

- [ ] You: set the repo secrets `HOST`, `USER`, `SSH_KEY`, `HOST_FINGERPRINT`. [1.8]
- [ ] Check: push a small commit to main. The "Deploy dokkr.kaarel.dev" action goes green and
      `pm2 logs dokkr` shows the restart.

## 5. App server

- [ ] You: Dokkr → Servers → New server: Ubuntu 24.04, CX33, your SSH key (`~/.ssh/hetzner.pub`),
      Daily backups on. [3]
- [ ] Check: the plan says "Set it up as an app server". After a few minutes the server page shows the agent
      as ready and "Apps on this server (0)".
- [ ] Check: `ssh root@<app server IP> docker ps` works (Caddy runs) and the Hetzner Console shows the server
      in the new project only.

## 6. Test app on a throwaway subdomain

Use a simple app, e.g. kaarel.dev or models.kaarel.dev, but on a new name so nothing live changes.

- [ ] You: Dokkr → New app → the repo, `main`, the app server. [4]
- [ ] You: Env → Paste a .env file (from `/root/<app>/.env` on the old box).
- [ ] Check: the first deploy log ends healthy and the deploy shows _Live_.
- [ ] You: Domains → add `test-models.kaarel.dev`. Add the A record it shows at the kaarel.dev DNS host.
- [ ] Check: within about 5 minutes the domain shows _Active_ and https://test-models.kaarel.dev loads with a
      valid certificate.
- [ ] Check: push a commit to that app's repo. Dokkr deploys it by itself and the site updates with no downtime.
- [ ] Check: roll back to the previous deploy from the Deploys tab, then deploy the newest again.
- [ ] Check (an app with files, e.g. home-dashboard): set Persistent folder `/app/data`, copy the data in [6],
      redeploy, and the data is still there.
- [ ] Check (an app with Postgres, e.g. a copy of rehviekspress): Add Postgres, restore a dump [5], deploy.
      The plan must say "Copy the database every night, encrypted, to the locked backup bucket".
- [ ] Check: within 15 minutes the shared Postgres page shows "Locked copies: Copied" for the database.
- [ ] Check: download that copy, decrypt it and restore it into a scratch database (restore drill in [5]).
      Do not move rehviekspress before this works.

## 7. Move the live apps (one at a time)

For each app: create it in Dokkr, paste env, (database, files), deploy, then change its live A record from
`157.180.94.129` to the app server's IP, wait for _Active_, then `pm2 delete <name> && pm2 save` and remove its
nginx site and old GitHub deploy workflow. [4]

- [ ] kaarel.dev
- [ ] models.kaarel.dev
- [ ] disc.kaarel.dev
- [ ] home.kaarel.dev (persistent folder, `TZ=Europe/Tallinn`)
- [ ] planner.kaarel.dev (persistent folder)
- [ ] rehviekspress.ee (database, build/start/release commands, 1 GB+ memory)
- [ ] rehvivordlus.ee (second app from the rehviekspress repo)
- [ ] Stays on pm2 for now: deals.kaarel.dev (worker, no web page), leads.kaarel.dev (docker-compose)

## 8. After the move

- [ ] Claude: later, when wanted: buy dokkr.dev and switch to it (see "Moving to dokkr.dev" in `docs/mvp.md`).
- [ ] Claude: later: a "restore this copy" button on the shared Postgres page.
- [ ] Claude: later: support workers without a web page, so deals.kaarel.dev can move too.
- [ ] Claude: later: fix the flaky CI test `operations/server/bundle.db.test.ts` ("runs every step after one
      approval"): it sometimes sees the plan executed twice. It passed on rerun (2026-11-10).

## If something breaks

- Dokkr does not start after a deploy: `pm2 logs dokkr --lines 100`. Roll back:
  `cd /root/dokkr && mv .output .output-bad && mv .output-prev .output && pm2 reload dokkr`.
- An app breaks after the A record switch: point the record back to `157.180.94.129`. The old pm2 process
  still runs until you delete it in step 7.
