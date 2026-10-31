# Deploying Orbit to https://orbit.kaarel.dev

The first-launch checklist, then day-to-day operation. Do the sections in order. Every value is the one to use.
Files: `ops/` (server, pm2, Caddy, deploy scripts), `.github/workflows/deploy.yml`, `src/platform/env-schema.ts`
(what production refuses).

## Shape

```
Internet ─▶ Caddy :443 (TLS, compression) ─▶ pm2 "orbit" (node .output/server/index.mjs, 127.0.0.1:3020)
                                              └▶ Postgres 17 (localhost, data on a Hetzner Volume)
                                                    └▶ pgBackRest ─▶ Object Storage (operator project)
GitHub Actions "Deploy" (manual) ─SSH─▶ orbit@server: git reset, ops/deploy.sh
```

One server, one Node process, user `orbit` (not root). Background jobs run in the same process under
Postgres advisory locks.

## 0. Confirm in writing before launch

Keep the replies in the operator archive.

- **Hetzner** (support ticket from the operator account): "Orbit resells Hetzner Cloud servers, Volumes, IPs,
  load balancers, DNS zones and Storage Boxes to its own customers, who never get Hetzner access. All resources sit in
  Orbit's own projects and Orbit pays Hetzner. Is this allowed under your terms (Cloud and Storage Box)? Is there
  anything we must show the end customer?" Ask in the same ticket for the limits in section 1.3.
- **Porkbun** (support@porkbun.com): "Orbit registers domains through the API in the end customer's own name (registrant
  = the customer) and charges them. Is reselling through the API allowed on a normal account? Do you need a reseller
  agreement, and who is the registrant of record for ICANN?" Also ask for the IP allowlist (section 7.4).
- **INWX**: the same question for .ee and .fi. Ask whether the account needs the reseller tier.

## 1. Hetzner

### 1.1 Projects

Create these in the Hetzner Console (Cloud):

| Project              | Purpose                                                                                               | Token in Orbit?                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `orbit-operator`     | Orbit's own server, Volume, Primary IPs and the bucket for Orbit's own DB backups                     | **No.** Orbit never gets this token, so a compromised Orbit cannot delete itself or its backups. |
| `orbit-backups`      | Backup Storage Boxes for shared Postgres, and the Object Storage buckets for managed-database backups | Yes, purpose **Backups**                                                                         |
| `orbit-workspaces-1` | Tenant resources. Add `-2`, `-3` … when one fills up                                                  | Yes, purpose **Workspaces**                                                                      |

### 1.2 API tokens (added in Orbit's operator console, never in `.env`)

For `orbit-backups` and each `orbit-workspaces-N`: Project → Security → API tokens → Generate, permission
**Read & Write**, description `orbit-production`. Copy it once. After the first deploy, sign in to the superadmin panel
(https://orbit.kaarel.dev/admin/sign-in, section 7.9) and add it
at https://orbit.kaarel.dev/admin/projects/new (name = project name, purpose as above, max workspaces **50** for the
first workspaces project, "accepts workspaces" on). Orbit stores it encrypted and checks it with one read.

### 1.3 Limits to request (support ticket, per project)

New accounts start with low limits. Ask for:

- `orbit-workspaces-N`: 200 servers, 200 Volumes, 200 Primary IPv4, 50 Floating IPs, 50 load balancers, 100 networks,
  100 firewalls, 50 certificates. Ask whether the API rate limit (3600 requests/hour per project) can be raised.
- `orbit-backups`: 10 Storage Boxes (BX11/BX21).
- Account-wide: the total server/core limit that covers all projects.

### 1.4 Object Storage (Console only: buckets and keys have no API)

- **Managed-database backups** (project `orbit-backups`): one bucket per location you offer, e.g.
  `orbit-db-backups-fsn1`, `orbit-db-backups-nbg1`, `orbit-db-backups-hel1` (bucket names are unique: add a suffix if one is
  taken). Versioning on. Lifecycle: delete noncurrent versions after 30 days. Then Security → S3 credentials → Generate.
  Put them in `.env` as `BACKUP_S3_ACCESS_KEY`, `BACKUP_S3_SECRET_KEY` and
  `BACKUP_S3_BUCKETS={"fsn1":"orbit-db-backups-fsn1","nbg1":"orbit-db-backups-nbg1","hel1":"orbit-db-backups-hel1"}`.
  Managed databases are offered only in these locations.
- **Orbit's own database** (project `orbit-operator`): one bucket in a **different location than the Orbit server**, e.g.
  `orbit-control-plane-hel1` when the server is in fsn1. Versioning on, Object Lock on with a default retention of
  14 days (governance), lifecycle: delete noncurrent versions after 45 days. Generate S3 credentials in this project.
  They go only into `/root/orbit-setup.env` on the server (section 3), never into `.env`.

The S3 keys cover their whole project. This is why the two kinds of backup live in two projects.

### 1.5 Backup Storage Box (shared Postgres on app servers)

After the first deploy: open the `orbit-backups` project page in Orbit's operator console and either order a box
(BX11 is enough to start) or register one you made in the Console (project `orbit-backups`). Sub-accounts need the box's
pinned host keys. Get them **from a Hetzner server** (port 23 is closed outside Hetzner), e.g. the Orbit server:

```sh
ssh-keyscan -p 23 uXXXXX.your-storagebox.de 2>/dev/null
```

Paste the output into the box's host keys field. Check one fingerprint against the Console (Storage Box → Overview).

### 1.6 The Orbit server

In project `orbit-operator`:

- Server: **CX33** (4 vCPU, 8 GB RAM, 80 GB disk), x86 (not CAX: the agent is built for x86_64), **Ubuntu 24.04**,
  location **fsn1**, IPv4 + IPv6, your SSH key, name `orbit-1`. 8 GB covers Node (about 1 GB), Postgres (half of RAM)
  and the build (3 GB, with 4 GB swap). Move to **CCX23** when CPU steal shows in the graphs.
- Volume: **20 GB**, same location, attached to `orbit-1`, filesystem ext4, **automount off** (the setup script mounts it
  at `/mnt/orbit-data`). Note its ID.
- Firewall (Hetzner Cloud Firewall, extra to ufw): inbound TCP 22, 80, 443 and UDP 443, ICMP. Apply to `orbit-1`.
- Turn on delete protection and rebuild protection for the server, the Volume and both Primary IPs.
- Reverse DNS of both Primary IPs: `orbit.kaarel.dev`.
- Hetzner server backups: on (about 20 % of the server price). They cover the root disk (`.env`, `/etc/orbit`), not the
  Volume. pgBackRest covers the database.

## 2. DNS

At the DNS host of `kaarel.dev` (Orbit never hosts `kaarel.dev`, see `RESERVED_DOMAINS`):

| Name               | Type | Value                                            | TTL |
| ------------------ | ---- | ------------------------------------------------ | --- |
| `orbit.kaarel.dev` | A    | IPv4 of `orbit-1`                                | 300 |
| `orbit.kaarel.dev` | AAAA | IPv6 of `orbit-1` (the `::1` address of its /64) | 300 |

Raise the TTL to 3600 once everything works. Optional: `kaarel.dev CAA 0 issue "letsencrypt.org"` (only if no other CA
issues for kaarel.dev). `db.orbit.kaarel.dev` is not used yet: managed databases are reached by IP. Skip the
delegation until the code uses it.

Resend records for the sender domain come in section 7.6.

## 3. Bootstrap the server

From your machine (needs the server IP and the Volume ID):

```sh
ssh-keygen -t ed25519 -N "" -C "github-actions-orbit-deploy" -f ./orbit-deploy-key   # for GitHub Actions
scp ops/server-setup.sh root@<ipv4>:/root/
ssh root@<ipv4>
```

On the server, create `/root/orbit-setup.env` (mode 600):

```sh
ORBIT_REPO=git@github.com:<owner>/orbit.git
ORBIT_VOLUME_ID=<volume id>
DEPLOY_PUBKEY="<contents of orbit-deploy-key.pub>"
ORBIT_BACKUP_S3_REGION=hel1
ORBIT_BACKUP_S3_BUCKET=orbit-control-plane-hel1
ORBIT_BACKUP_S3_ACCESS_KEY=<operator project S3 access key>
ORBIT_BACKUP_S3_SECRET_KEY=<operator project S3 secret key>
```

Then `bash /root/server-setup.sh`. The first run stops at the clone and prints the server's deploy key: add it to the
GitHub repository (Settings → Deploy keys, **read-only**, title `orbit-1`), then run the script again. It is safe to run
any number of times. It sets up: packages, 4 GB swap, ufw (22, 80, 443), fail2ban (SSH), unattended security upgrades
(no automatic reboot), SSH keys-only, user `orbit`, the Volume at `/mnt/orbit-data`, Postgres 17 (PGDG) with its data on
the Volume, role and database `orbit`, Caddy with `ops/caddy/Caddyfile`, fnm + Node 22.23.4, pnpm 10.19.0 (corepack),
pm2 (systemd unit `pm2-orbit`, pm2-logrotate), Bun 1.4.4, the clone at `/home/orbit/orbit`, a first `.env`, Orbit's
own Postgres settings and pgBackRest (stanza `orbit`, weekly full Sunday 03:15 UTC, daily diff, WAL archiving, first
full backup).

**Why a non-root user:** the app, pm2 and the deploy SSH key have no root. pm2 runs from the `pm2-orbit` systemd unit,
which `pm2 startup -u orbit` writes, so restarts and reboots work the same as under root. Root SSH stays for the
operator with keys only.

**Copy to the password manager now:** `/etc/orbit/backup-cipher-pass` (without it no backup can be read),
`/etc/orbit/db-password`, and later the finished `.env`.

Optional dead man's switch for backups: put a Sentry cron monitor or healthchecks.io ping URL in
`/etc/orbit/backup-ping-url`. Each successful backup calls it; a missing call raises the alert.

## 4. Secrets

| Secret                                    | Make it with                                                    | Rotate                                                                                                                                                                                                                                                         |
| ----------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AUTH_SECRET`                             | `openssl rand -base64 48` (the setup script does it)            | Replace and deploy. Everyone is signed out. MCP OAuth tokens keep working.                                                                                                                                                                                     |
| `ENCRYPTION_KEYS`                         | `v1:$(openssl rand -base64 32)` (the setup script does it)      | Put the new key **first**: `v2:<new>,v1:<old>`, deploy. New writes use v2; v1 still decrypts old rows. Never remove an old key: there is no re-encryption job yet, and rows encrypted with a removed key are lost (Hetzner tokens, S3 and database passwords). |
| Postgres `orbit` password                 | setup script (`/etc/orbit/db-password`)                         | `ALTER ROLE orbit PASSWORD '…'`, update `POSTGRES_URL`, deploy.                                                                                                                                                                                                |
| pgBackRest cipher pass                    | setup script (`/etc/orbit/backup-cipher-pass`)                  | Do not rotate. A new pass needs a new repository and a fresh full backup.                                                                                                                                                                                      |
| Webhook secrets (GitHub, Stripe, Porkbun) | Generated by the provider, or `openssl rand -hex 32` for GitHub | Set the new value at the provider and in `.env` together, then deploy.                                                                                                                                                                                         |

Production refuses to start with a weak or missing secret (section 5). The refusal names the variable, never the value.

## 5. `.env` (`/home/orbit/orbit/.env`, mode 600)

The setup script writes it from `.env.example` with `APP_ENV`, `VITE_APP_ENV`, `BASE_URL`, `POSTGRES_URL`,
`AUTH_SECRET`, `ENCRYPTION_KEYS` and `AGENT_BINARY_PATH` filled. Fill in the rest:

| Variable                                                                    | Production value                                                                                                             |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `APP_ENV`, `VITE_APP_ENV`                                                   | `production` (both)                                                                                                          |
| `BASE_URL`                                                                  | `https://orbit.kaarel.dev`                                                                                                   |
| `OPERATOR_EMAILS`                                                           | who gets operator alert emails (low registrar balance, failed refunds), comma-separated. It gives **no** access to `/admin`. |
| `RESEND_API_KEY`, `EMAIL_FROM`                                              | section 7.6; `Orbit <orbit@kaarel.dev>`                                                                                      |
| `GITHUB_CLIENT_ID/SECRET`                                                   | GitHub sign-in (optional, set both or neither). Callback URL: `https://orbit.kaarel.dev/api/auth/callback/github`            |
| `GOOGLE_CLIENT_ID/SECRET`                                                   | **required**: Google sign-in, and the only way into the superadmin panel. Section 7.9                                        |
| `HETZNER_API_BASE`                                                          | **empty**                                                                                                                    |
| `STRIPE_SECRET_KEY`, `VITE_STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET` | section 7.1 (live keys only)                                                                                                 |
| `ORBIT_MARKUP_PCT`, `DEFAULT_SPEND_CAP_CENTS`                               | `20`, `5000` (or your choice)                                                                                                |
| `ANTHROPIC_API_KEY`, `ASSISTANT_MODEL`, `ASSISTANT_MONTHLY_BUDGET_CENTS`    | section 7.7                                                                                                                  |
| `ASSISTANT_FAKE_MODEL`                                                      | **empty**                                                                                                                    |
| `BACKUP_S3_*`                                                               | section 1.4 (managed-database buckets); `BACKUP_S3_URI_STYLE=host`                                                           |
| `AGENT_BINARY_PATH`                                                         | `/home/orbit/orbit/agent/dist/orbit-agent` (built by every deploy)                                                           |
| `GITHUB_APP_*`, `GITHUB_WEBHOOK_SECRET`                                     | section 7.2                                                                                                                  |
| `GITLAB_*`                                                                  | section 7.3                                                                                                                  |
| `PORKBUN_*`, `INWX_*`, domain prices                                        | sections 7.4 and 7.5                                                                                                         |
| `SENTRY_DSN`, `VITE_SENTRY_DSN`                                             | section 7.8 (same DSN in both)                                                                                               |

Node reads this file itself (`node --env-file=.env`, see `ops/pm2.config.cjs`). Put values with spaces, `#` or
newlines in double quotes.

Check it before the first deploy, without starting the app:

```sh
cd ~/orbit && node --experimental-strip-types --env-file=.env -e 'import("./src/platform/env-schema.ts").then(m => { m.parseServerEnv(process.env); console.log("env ok") }).catch(e => { console.error(e.message); process.exit(1) })'
```

Production refuses to start when (full list in `src/platform/env-schema.ts`, tests in `env-schema.test.ts`):
`HETZNER_API_BASE` is set (fake Hetzner); `ASSISTANT_FAKE_MODEL` is set; `VITE_APP_ENV` is not production; `BASE_URL` is
not https; `AUTH_SECRET` is shorter than 32; an encryption key is not 32 base64 bytes or a version repeats;
`OPERATOR_EMAILS` is empty; `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` are missing; Stripe keys are missing or not live, or the webhook secret is missing; `RESEND_API_KEY` is
missing; Porkbun sandbox keys, a Porkbun key without its webhook secret, INWX OT&E; half-set pairs (social logins, GitLab,
S3 keys, GitHub App without key/slug/webhook secret or without user authorization); an http S3 endpoint; a bad Sentry DSN;
and `NODE_ENV=production` without `APP_ENV`. Separately, the fake registrars, the test card and the fake charge gateway
exist only when `APP_ENV=development`, app servers and managed databases refuse to launch without a built agent, and
the dev seeds refuse unless `APP_ENV=development`.

## 6. GitHub repository

Settings → Secrets and variables → Actions (environment `production`, created by the first run, or repository secrets):

| Secret             | Value                                                                                         |
| ------------------ | --------------------------------------------------------------------------------------------- |
| `HOST`             | `orbit.kaarel.dev` (or the IPv4)                                                              |
| `USER`             | `orbit`                                                                                       |
| `SSH_KEY`          | contents of `orbit-deploy-key` (the private half from section 3). Then delete the local file. |
| `HOST_FINGERPRINT` | printed at the end of `server-setup.sh` (`SHA256:…`). Pins the server's host key.             |

Optional: Settings → Environments → `production` → required reviewers, so a deploy needs a click from you.

## 7. Outside services

### 7.1 Stripe (live mode)

1. Account country Estonia. Activate payments, set the statement descriptor `ORBIT` and the support email.
2. **Stripe Tax:** Settings → Tax. Origin address = the company address in Estonia. Add registrations: **Estonia** (VAT)
   and **EU One-Stop Shop (Union OSS)** once registered with EMTA, because Orbit sells to consumers in other EU
   countries. Default product tax code: _Electronically supplied services_ (`txcd_10000000`); ask the accountant whether
   a more exact code fits hosting and domains. Prices exclude VAT; every invoice has `automatic_tax`. Reverse charge
   for EU business customers needs no extra Stripe setting: Stripe Tax with the Union OSS registration applies it to
   customers with an EU VAT ID (Billing → Business details).
3. **Webhook:** Developers → Webhooks → Add endpoint `https://orbit.kaarel.dev/api/stripe/webhook`, API version
   `2026-09-30.endive` (the version of the `stripe` package), events:
   `setup_intent.succeeded`, `payment_method.detached`, `invoice.paid`, `invoice.payment_failed`,
   `customer.tax_id.updated`.
   Copy the signing secret to `STRIPE_WEBHOOK_SECRET`.
4. **Keys:** a restricted key is safer than the secret key. If you use one (`rk_live_…`), give it write access to
   Customers, SetupIntents, PaymentMethods, Invoices, Invoice items, Credit notes, Refunds and PaymentIntents, read
   access to everything else Billing uses. `pk_live_…` goes to `VITE_STRIPE_PUBLISHABLE_KEY` (baked into the browser
   build, so a change needs a deploy).
5. **3-D Secure / Radar:** keep Radar's default rules. Add the rule "Request 3D Secure if 3D Secure is supported". The
   browser flows already handle `requires_action`; off-session charges that need 3-D Secure fail and email the owner.
6. Test once in live mode with your own card: add a card, launch the smallest server, delete it, check the invoice at
   month end.

### 7.2 GitHub App (app deploys)

github.com → Settings → Developer settings → GitHub Apps → New (under the account or organisation that owns Orbit):

| Field                                                  | Value                                                                                                                      |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Name                                                   | `Orbit Deploys` (slug becomes `GITHUB_APP_SLUG`, e.g. `orbit-deploys`)                                                     |
| Homepage URL                                           | `https://orbit.kaarel.dev`                                                                                                 |
| Callback URL                                           | `https://orbit.kaarel.dev/api/git/github/setup`                                                                            |
| Request user authorization (OAuth) during installation | **on** (production requires it: it proves the person owns the installation)                                                |
| Setup URL                                              | `https://orbit.kaarel.dev/api/git/github/setup`, "Redirect on update" on (used when GitHub skips OAuth)                    |
| Webhook                                                | active, URL `https://orbit.kaarel.dev/api/webhooks/github`, secret `openssl rand -hex 32` → `GITHUB_WEBHOOK_SECRET`        |
| Repository permissions                                 | Contents: **Read-only**; Metadata: **Read-only**; Commit statuses: **Read and write**. Nothing else (Checks are not used). |
| Account permissions                                    | none                                                                                                                       |
| Subscribe to events                                    | **Push** (installation events arrive without a subscription)                                                               |
| Where can it be installed                              | Any account                                                                                                                |

Then: App ID → `GITHUB_APP_ID`; Client ID → `GITHUB_APP_CLIENT_ID`; Generate a client secret → `GITHUB_APP_CLIENT_SECRET`;
Generate a private key → `GITHUB_APP_PRIVATE_KEY` (the PEM on one line with literal `\n`, in double quotes).

### 7.3 GitLab OAuth application

gitlab.com → User settings → Applications (or a group's Applications):
name `Orbit`, redirect URI `https://orbit.kaarel.dev/api/git/gitlab/callback`, confidential **on**, scopes **`api`** and
**`read_user`** (Orbit reads repositories, adds project webhooks and posts commit statuses). Application ID →
`GITLAB_CLIENT_ID`, secret → `GITLAB_CLIENT_SECRET`, `GITLAB_BASE_URL=https://gitlab.com`.

### 7.4 Porkbun

1. Test the whole flow first **locally** with sandbox keys (`pk1_sb_…`, `sk1_sb_…`) and `APP_ENV=development`.
   Production refuses sandbox keys.
2. Production: Account → API Access → create a key pair → `PORKBUN_API_KEY`, `PORKBUN_SECRET_KEY`. Turn on API access for
   the account. Restrict the key to the server's IPv4 and IPv6 if Porkbun offers it for your account (ask support).
3. Prepay the account balance (registrations draw from it). `REGISTRAR_LOW_BALANCE_EUR=100` emails operators below that.
4. Webhook: create it through the API (`POST /webhook/create`) for `https://orbit.kaarel.dev/api/webhooks/porkbun`,
   events `domain.registered`, `domain.renewed`, `domain.transfer.completed`, `domain.expiring`. Put the returned
   signing secret in `PORKBUN_WEBHOOK_SECRET`.

### 7.5 INWX (.ee, .fi and TLDs Porkbun lacks)

1. Make an OT&E account at https://ote.inwx.com and test locally with `INWX_OTE=true`, `APP_ENV=development`.
   Check the .ee `extData` keys there. Production refuses `INWX_OTE`.
2. Production: an INWX account (company, with the reseller tier if INWX asks), prepaid balance. Create an API sub-user
   **without 2FA** (Orbit's client does not send a TAN) and with rights for domains and contacts only →
   `INWX_USERNAME`, `INWX_PASSWORD`. Restrict it to the server IPs in INWX's account settings.

### 7.6 Resend

Add domain `kaarel.dev` (region EU). Add the DNS records Resend shows (DKIM TXT on `resend._domainkey`, the MX and SPF
TXT on the `send` subdomain). Add `_dmarc.kaarel.dev TXT "v=DMARC1; p=quarantine; rua=mailto:<you>"` if there is none.
Wait for "Verified". API key with "Sending access" for this domain only → `RESEND_API_KEY`.
`EMAIL_FROM=Orbit <orbit@kaarel.dev>`.

### 7.7 Anthropic (in-app assistant)

Console → a workspace `orbit-production` → API key → `ANTHROPIC_API_KEY`. `ASSISTANT_MODEL=claude-sonnet-5-5`.
`ASSISTANT_MONTHLY_BUDGET_CENTS=500` is Orbit's cap per customer workspace and month. Also set a monthly spend limit on
the Anthropic workspace (e.g. US$ 200) as the hard stop. Leave the key empty to turn the assistant off.

### 7.8 Sentry

One project, platform JavaScript (React), name `orbit`, data region EU. Copy the DSN to `SENTRY_DSN` and
`VITE_SENTRY_DSN`. Only production reports. Events are scrubbed before they leave (`src/platform/sentry-scrub.ts`:
tokens, passwords, cookies, request bodies, query strings). In the project settings also turn on "Data Scrubber" and
"Prevent storing of IP addresses". Add an uptime monitor for `https://orbit.kaarel.dev/api/health` (every minute, alert
after 2 failures).

### 7.9 Google OAuth client (sign-in and the superadmin panel)

The superadmin panel (`/admin`) opens only for `kaareloun@gmail.com` (hard-coded in
`src/features/accounts/server/superadmin.ts`) and only in a session that signed in with Google, where Google's ID token
says the email is verified. A password or GitHub session for the same email gets a 404. Its sign-in page is
https://orbit.kaarel.dev/admin/sign-in (no other page links to it).

1. https://console.cloud.google.com → create a project `orbit` (or reuse one).
2. APIs & Services → **OAuth consent screen** (Google Auth Platform → Branding / Audience / Data access):
   - App name `Orbit`, user support email and developer contact `kaareloun@gmail.com`, app logo optional.
   - Authorized domain `kaarel.dev`; home page `https://orbit.kaarel.dev`, privacy policy and terms URLs when they exist.
   - Audience **External**, publishing status **In production** (in "Testing" only listed test users can sign in, and
     refresh tokens expire after 7 days).
   - Scopes: `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile` only. These are non-sensitive, so no
     Google verification review is needed.
3. APIs & Services → **Credentials** → Create credentials → **OAuth client ID**:
   - Application type **Web application**, name `orbit`.
   - Authorized JavaScript origins: `https://orbit.kaarel.dev` and `http://localhost:3010`.
   - Authorized redirect URIs: `https://orbit.kaarel.dev/api/auth/callback/google` and
     `http://localhost:3010/api/auth/callback/google`.
4. Copy the client ID to `GOOGLE_CLIENT_ID` and the secret to `GOOGLE_CLIENT_SECRET`. Production refuses to start
   without both.
5. Development: with both empty and `APP_ENV=development`, the owner opens `/admin` after a normal password sign-in and
   the panel shows a "Dev bypass" banner. With the keys set, development needs Google too. A separate dev client with
   only the localhost URIs keeps production's secret off laptops.

## 8. First deploy

1. On the server as `orbit`: `cd ~/orbit && bash ops/deploy.sh`. It installs, builds into `.output-next`, builds the
   agent (`ops/build-agent.sh`, only when its code changed), runs migrations, swaps the build in, starts pm2 and waits for
   `/api/health`. Then `pm2 save`.
2. From then on: GitHub → Actions → **Deploy orbit.kaarel.dev** → Run workflow. It runs the same script after
   `git reset --hard origin/main`.

## 9. Smoke tests (after the first deploy and after big changes)

| Check                                                                                      | Expected                                                                                                                                                  |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `curl -sS https://orbit.kaarel.dev/api/health`                                             | `{"status":"ok","database":"ok","agent":"ok"}`, HTTP 200                                                                                                  |
| `curl -sSI https://orbit.kaarel.dev/`                                                      | 200; headers `content-security-policy`, `strict-transport-security`, `x-frame-options: DENY`, `referrer-policy`, `permissions-policy`; no `server` header |
| `curl -sSI http://orbit.kaarel.dev/`                                                       | 308 to https                                                                                                                                              |
| `curl -sS https://orbit.kaarel.dev/.well-known/oauth-authorization-server`                 | JSON with `issuer` on `https://orbit.kaarel.dev`                                                                                                          |
| `curl -sSI https://orbit.kaarel.dev/api/agent/binary`                                      | 200, `x-orbit-agent-sha256` header                                                                                                                        |
| Sign up with a new email                                                                   | the verification email arrives from `orbit@kaarel.dev`; the session cookie is `__Secure-better-auth.session_token`, Secure, HttpOnly                      |
| `/admin/sign-in` → Continue with Google as `kaareloun@gmail.com`                           | `/admin` opens without a dev-bypass banner. Add the `orbit-backups` and `orbit-workspaces-1` tokens (1.2) and the backup box (1.5)                        |
| Sign in with a password (any account, the owner's too), then open `/admin`                 | 404 "Lost in space"                                                                                                                                       |
| Billing → add a card (live)                                                                | Stripe Elements loads (no CSP errors in the browser console), 3-D Secure works                                                                            |
| Launch the smallest server, then delete it                                                 | plan → approve → running; the audit log shows both                                                                                                        |
| Create an app server and connect GitHub                                                    | install flow returns to Orbit; a push deploys; the commit gets a status                                                                                   |
| Ask the assistant "What will this month cost?"                                             | answer streams (not the demo model)                                                                                                                       |
| Stripe Dashboard → Webhooks → endpoint                                                     | recent deliveries return 200                                                                                                                              |
| `sudo -u postgres pgbackrest --stanza=orbit info` (as root)                                | one full backup, WAL archive current                                                                                                                      |
| Browser console on any page: `setTimeout(() => { throw new Error("orbit sentry check") })` | the event appears in Sentry within a minute                                                                                                               |

## 10. Rollback

- **Bad build, no schema change:** as `orbit`: `cd ~/orbit && bash ops/rollback.sh`. It puts `.output-prev` back,
  resets the clone to that commit and restarts. Seconds.
- **Older commit:** `git reset --hard <sha> && bash ops/deploy.sh`.
- **A migration broke data:** migrations are not rolled back. Write a forward fix. For lost data, restore the database to
  a point in time (`ops/backup-check.md` steps, then `pgbackrest restore --delta --type=time --target=…` on the real
  cluster with Orbit stopped: `pm2 stop orbit`).

## 11. Running it

- Logs: `pm2 logs orbit`, `journalctl -u caddy`, `journalctl -u postgresql@17-main`. Caddy keeps no access log: URLs carry
  the landing prompt and OAuth codes.
- Restart: `pm2 restart orbit`. Status: `pm2 status`. pm2 restarts the app after a crash and after a reboot.
- Reboot when `/var/run/reboot-required` exists (unattended upgrades never reboot by themselves).
- Node upgrade: change `.nvmrc`, deploy (fnm installs it), then as root rerun `ops/server-setup.sh` with the new
  `NODE_VERSION` so pm2 and its systemd unit move too.
- Backups: `ops/backup-check.md`, monthly.
- New agent code reaches only servers created after the deploy. A server that was bootstrapping during a deploy that
  changed the agent fails its sha256 check: delete and recreate it.

- Encryption key rotation:
  1. Make a key: `openssl rand -base64 32`. Put it **first** in `ENCRYPTION_KEYS` with the next version, e.g.
     `v2:<new>,v1:<old>`. New secrets now use `v2`; `v1` values still decrypt.
  2. `pm2 restart orbit`, then as `orbit`: `cd ~/orbit && pnpm secrets:reencrypt`. It re-encrypts every `v1` value in all
     text and jsonb columns and prints a count per column. Run it a second time; it must print no columns.
  3. Remove `v1:<old>` from `ENCRYPTION_KEYS` and restart. Keep the old key offline until the next backup check passes.
- Stuck domain transfers: operators get one email per transfer still pending after 10 days. Check it at the registrar.

## 12. Open before public launch

- The CSP allows inline scripts. TanStack Start can pass a nonce to the router stream, but Orbit has no per-request
  nonce wiring yet. Add it after launch and check the browser console on every page type, Stripe Elements included.
