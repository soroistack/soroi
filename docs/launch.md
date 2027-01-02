# Launch runbook

Nothing here is automatic. Every step that changes production needs the owner's yes.

## Shape

- All four apps run on the same Dokkr server (`dokkr-server`), because Dokkr's shared Postgres listens only there.
- One database, owned by Account. Account's schema is `auth`. Notes and Issues own `notes` and `issues`.
- Each app has its own role `soroi_<id>`. Account's release grants what it may read (`apps/account/src/features/app-access/server/grants.ts`): who is signed in, and nothing secret.
- Only Account migrates `auth`. Each image migrates its own schema with its release command.
- E-mail stays off until `RESEND_API_KEY` is set. Until then sign-up is closed.

`ops/launch/test-roles.sh` builds the apps like their Dockerfiles and proves all of this on a throwaway local database. Run it before each launch step.

## Dokkr apps

Repo `soroistack/soroi`, branch `main`, root folder `.`, build mode `dockerfile`, port 3000, deploy on push off.

| App | Dockerfile | Health check | Release command | Domain |
| --- | --- | --- | --- | --- |
| `account` | `apps/account/Dockerfile` | `/api/health` | `node .output/release.cjs` | account.soroi.dev |
| `notes` | `apps/notes/Dockerfile` | `/api/health` | `node .output/release.cjs` | notes.soroi.dev |
| `issues` | `apps/issues/Dockerfile` | `/api/health` | `node .output/release.cjs` | issues.soroi.dev |
| `soroi-site` | `apps/site/Dockerfile` | `/` | none | soroi.dev, www.soroi.dev |

Second wave (prepared 2026-12-01). The owner needs no data from the old apps.

| App | Dockerfile | Health check | Release command | Domain | Database |
| --- | --- | --- | --- | --- | --- |
| `translate` | `apps/translate/Dockerfile` | `/api/health` | `node .output/release.cjs` | translate.soroi.dev | Account's, role `soroi_translate` |
| `design` | `apps/design/Dockerfile` | `/api/health` | `node .output/release.cjs` | design.soroi.dev | Account's, role `soroi_design` |
| `secrets` | `apps/secrets/Dockerfile` | `/api/health` | `node .output/release.cjs` | secrets.soroi.dev | Account's, role `soroi_secrets` |
| `posts` (added 2026-12-02) | `apps/posts/Dockerfile` | `/api/health` | `node .output/release.cjs` | posts.soroi.dev | Account's, role `soroi_posts` |
| `calendar` (added 2026-12-03) | `apps/calendar/Dockerfile` | `/api/health` | `node .output/release.cjs` | calendar.soroi.dev | Account's, role `soroi_calendar`; Notes' release grants it `notes.page` |
| `docs` (added 2026-12-03) | `apps/docs/Dockerfile` | `/api/health` | `node .output/release.cjs` | docs.soroi.dev | Account's, role `soroi_docs` |
| `sheets` (added 2026-12-03) | `apps/sheets/Dockerfile` | `/api/health` | `node .output/release.cjs` | sheets.soroi.dev | Account's, role `soroi_sheets` |
| `split` (added 2026-12-04) | `apps/split/Dockerfile` | `/api/health` | `node .output/release.cjs` | split.soroi.dev | Account's, role `soroi_split` |
| `photos` (added 2026-12-04) | `apps/photos/Dockerfile` | `/api/health` | `node .output/release.cjs` | photos.soroi.dev | Account's, role `soroi_photos`; persistent folder `/data` (originals) |
| `time` (added 2026-12-04) | `apps/time/Dockerfile` | `/api/health` | `node .output/release.cjs` | time.soroi.dev | Account's, role `soroi_time` |
| `chat` (added 2026-12-08) | `apps/chat/Dockerfile` | `/api/health` | `node .output/release.cjs` | chat.soroi.dev | Account's, role `soroi_chat`; persistent folder `/data` (files) |
| `support` (added 2026-12-09) | `apps/support/Dockerfile` | `/api/health` | `node .output/release.cjs` | support.soroi.dev | Account's, role `soroi_support`; MX of support.soroi.dev to Resend Receiving |
| `mail` (not made yet) | `apps/mail/Dockerfile` | `/api/health` | `node .output/release.cjs` | mail.soroi.dev | Account's, role `soroi_mail`; persistent folder `/data` (mails); public port 25/tcp; MX of in.mail.soroi.dev to mail.soroi.dev, see `apps/mail/README.md` |
| `send` (not made yet) | `apps/send/Dockerfile` | `/api/health` | `node .output/release.cjs` | send.soroi.dev | Account's, role `soroi_send`; Amazon SES, see `apps/send/README.md` |
| `ads` | `apps/ads/Dockerfile` | `/api/health` | `node .output/release.cjs` | campaigns.soroi.dev | Account's, role `soroi_ads` |
| `newsletters` | `apps/newsletters/Dockerfile` | `/api/health` | `node .output/release.cjs` | newsletters.soroi.dev | Account's, role `soroi_newsletters`; sends through `send` |
| `apis` | `apps/apis/Dockerfile` | `/api/health` | `node .output/release.cjs` | apis.soroi.dev | Account's, role `soroi_apis` |
| `pdf` (added 2026-12-10) | `apps/pdf/Dockerfile` | `/api/health` | `node .output/release.cjs` | pdf.soroi.dev | Account's, role `soroi_pdf`; persistent folder `/data` (`PDF_DIR`) or an attached bucket |
| `analytics` | `apps/analytics/Dockerfile` | `/api/health` | `node .output/release.mjs` | analytics.soroi.dev | its own, plus role `soroi_analytics` |
| `monitor` (on Soroi Deploy still `errors`) | `apps/monitor/Dockerfile` | `/api/health` | none | monitor.soroi.dev | SQLite in `/data`, plus role `soroi_monitor` |
| `git` | `apps/git/suite.Dockerfile` | `/health` | none | git.soroi.dev | its own, repos in `/data`, plus role `soroi_git` |

`/data` of Monitor, Git and Photos is not in the nightly copies. Photos keeps every original there, so it stays a beta until its files have a backup or object storage (KAA-36). Deploy moves last (`docs/plans/deploy-central-login.md`).

## Env

| Variable | account | notes | issues |
| --- | --- | --- | --- |
| `BASE_URL` | https://account.soroi.dev | https://notes.soroi.dev | https://issues.soroi.dev |
| `SOROI_DOMAIN` | soroi.dev | soroi.dev | soroi.dev |
| `AUTH_SECRET` | same in all three | same | same |
| Database | `DATABASE_URL` (set by Dokkr) | `POSTGRES_URL` (`soroi_notes`) | `DATABASE_URL` (`soroi_issues`) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | yes | no | no |

Second wave, next to `SOROI_DOMAIN` and the shared `AUTH_SECRET`:

- mail: `BASE_URL`, `POSTGRES_URL` with its role and the settings in `apps/mail/README.md`.
- translate, design, secrets, posts, calendar, docs, sheets, photos, split, time, chat, ads, support, send, newsletters, apis: `BASE_URL`, `POSTGRES_URL` with their role. Calendar fetches public holidays from https://date.nager.at, so it needs outbound HTTPS.
- analytics: `BASE_URL`, `IDENTITY_DATABASE_URL` with its role. Dokkr sets `DATABASE_URL`.
- monitor: `BASE_URL`, `POSTGRES_URL` with its role. Persistent folder `/data`.
- git: `PLAINGIT_URL`, `SOROI_AUTH_DATABASE_URL` with its role, `SOROI_AUTH_SECRET`, `SOROI_GIT_ADMINS`. Dokkr sets `DATABASE_URL`. Persistent folder `/data`. HTTPS only, no SSH.

The image sets `APP_ENV`, `NODE_ENV` and `PORT`. The domain is baked in at build time (`VITE_SOROI_DOMAIN`, default soroi.dev). Never set `DEV_LOGIN`.

## Order

1. **Backups.** Open the shared Postgres page in Dokkr and check that last night's locked copies are there. Do one restore of any copy (Dokkr docs, `docs/mvp.md`). Put `OFFSITE_BACKUP_PASSPHRASE` and `AUTH_SECRET` in the password manager.
2. **DNS.** A records for `account`, `notes` and `issues` to 135.181.27.165. Change `@` and `www` in step 8.
3. **Account.** Create the app with a shared database and set its env. Dokkr sets `DATABASE_URL`, and Account reads it. Deploy. Its release makes the `auth` schema.
4. **Roles.** On the server, as the Postgres superuser, run `ops/launch/roles.sql` in Account's database with two new random passwords. Deploy Account again: its release grants the new roles.
5. **Notes and Issues.** Create the apps without a database, set their env with the roles from step 4, and deploy.
6. **Owner.** Create the owner's user: `pnpm user:create <email>` against the production database, or Google sign-in for an existing user. Turn on two-factor.
7. **Check.** Sign in at Account, open Notes and Issues, make a page and an issue, switch between them, sign out in one and see that the others are signed out.
8. **Landing page.** Create `soroi-site`, deploy it, then point `@` and `www` at the server.
9. The next morning, check that the nightly copy holds Account's database, and restore it once into a local Postgres.

## After the switch to Soroi Deploy

Soroi Deploy (deploy.soroi.dev) gives each app its own Docker network. Postgres joins an app's network only when Deploy knows that the app uses a database. The roles below were made by hand with `roles.sql`, so Deploy does not know them yet. Adopt each one with `share_app_database` before the app's next deploy, with `fromAppId` = Account:

| App | `role` | `envKey` |
| --- | --- | --- |
| `notes` | `soroi_notes` | `POSTGRES_URL` |
| `issues` | `soroi_issues` | `DATABASE_URL` |
| `translate` | `soroi_translate` | `POSTGRES_URL` |
| `design` | `soroi_design` | `POSTGRES_URL` |
| `secrets` | `soroi_secrets` | `POSTGRES_URL` |
| `posts` | `soroi_posts` | `POSTGRES_URL` |
| `calendar` | `soroi_calendar` | `POSTGRES_URL` |
| `docs` | `soroi_docs` | `POSTGRES_URL` |
| `sheets` | `soroi_sheets` | `POSTGRES_URL` |
| `photos` | `soroi_photos` | `POSTGRES_URL` |
| `split` | `soroi_split` | `POSTGRES_URL` |
| `time` | `soroi_time` | `POSTGRES_URL` |
| `chat` | `soroi_chat` | `POSTGRES_URL` |
| `support` | `soroi_support` | `POSTGRES_URL` |
| `mail` | `soroi_mail` | `POSTGRES_URL` |
| `send` | `soroi_send` | `POSTGRES_URL` |
| `ads` | `soroi_ads` | `POSTGRES_URL` |
| `newsletters` | `soroi_newsletters` | `POSTGRES_URL` |
| `apis` | `soroi_apis` | `POSTGRES_URL` |
| `map` | `soroi_map` | `POSTGRES_URL` |
| `analytics` | `soroi_analytics` | `IDENTITY_DATABASE_URL` |
| `errors` (Monitor) | `soroi_monitor` | `POSTGRES_URL` |
| `git` | `soroi_git` | `SOROI_AUTH_DATABASE_URL` |

Deploy gives the role a new password, writes the URL into `envKey` and restarts the app. The role keeps its schema. Account's release grants its rights again on every deploy. `soroi_deploy` is not an app on Dokkr and stays as it is.

Before the first adoption, run `roles.sql` once more without passwords. It gives the `drizzle` schema to Account's role, so Account's release can grant it.

A new app after the switch needs no SSH:

1. Set `accountDatabase` (`"tenant"` or `"reader"`) on the app in `packages/suite/src/apps.ts`.
2. `share_app_database` with `fromAppId` = Account, `role` = `soroi_<id>`, `envKey` = `POSTGRES_URL`, and `allowCreate: true` for a tenant.
3. Deploy Account, then the new app, then every other live app (the app switcher is built in).

## Restore

A nightly copy is a full dump of Account's database, with all schemas. Roles are not in it. Restore with `pg_restore --no-owner`, then run `ops/launch/roles.sql` again, make each schema's owner its app role and deploy Account and Notes again for the grants.

## Adding an app later

Set `accountDatabase` in `packages/suite/src/apps.ts` (role `soroi_<id>`), add its checks to `test-roles.sh`, and before Soroi Deploy also its role to `roles.sql`. Give it a Dockerfile, `migrate: "manual"` in production and a server-side base URL on its own port, and add its id to `liveApps` in `packages/suite/src/apps.ts`. Add its public key to `projectKeys` in `packages/suite/src/telemetry.ts` and give it a landing page. Deploy every live app again, because the app switcher is built in.

Deploy still calls its public URL from the server (`platform/base-url.ts`).

## Back out

The apps hold no old data, so the way back is to remove their domains. Dokkr keeps the database and its nightly copies.
