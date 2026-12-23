# Soroi Account

The suite's login service at account.soroi.dev. People sign in here once and are signed in to every Soroi app. It owns users, sessions and workspaces, through `@soroi/auth`. Linear: TSC-321.

## Run it

Needs Node 24.7+ (`fnm use`), because `@soroi/auth` uses the built-in argon2id.

```sh
pnpm install
cp .env.example .env   # then set AUTH_SECRET: bunx soroi-auth secret
pnpm db:migrate        # the auth tables in the shared "soroi" database
pnpm seed              # Mari, Dev, Jaan and Liis in Acme, and Mari's Side projects
pnpm dev               # http://account.soroi.localhost:3075
```

Every seeded user has the password `soroi-demo-2026`. Mari (`mari@soroi.test`) owns both workspaces. `/auth/dev` signs in as `DEV_LOGIN` without a password. E-mails (sign-up and extra e-mail links) print to the dev server console.

## Pages

| Page                                                                             | What it does                                                                               |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `/`                                                                              | Greeting, the active workspace, two-factor status, signed-in devices and the suite's apps  |
| `/profile`                                                                       | Name, e-mail addresses (add, make main, remove), time format, pinned apps, delete          |
| `/security`                                                                      | Two-factor sign-in (authenticator app, recovery codes) and signed-in devices with sign-out |
| `/workspace`                                                                     | Rename, members summary, transfer ownership, leave (members) or delete (owner)             |
| `/people`                                                                        | Members, roles, invites                                                                    |
| `/billing`                                                                       | Costs per app, card, company details and invoices, for owners and admins                   |
| `/login`, `/signup`, `/invite`, `/welcome`, `/welcome/apps`, `/login/two-factor` | Sign-in flows                                                                              |

The workspace switcher in the header is the shared one from `@soroi/suite`. Switching changes the session's active workspace, so every app follows.

## Google sign-in

"Continue with Google" shows on `/login` and `/signup` only when both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set. Without them, `/profile` hides the Google row too.

1. Google Cloud console > APIs & Services > Credentials > Create credentials > OAuth client ID, type "Web application".
2. Authorized redirect URIs:
   - `http://account.soroi.localhost:3075/auth/google/callback`
   - `https://account.soroi.dev/auth/google/callback`
3. Put the client ID and secret in `.env` (and in the production app's env), then restart the server.

The button links to `/auth/google?next=<page>`. After the Google round trip, the person lands on `next`: a page here or on another Soroi app. `/profile` links an existing account with `/auth/google?link=1&next=/profile`. Failed sign-ins come back to `/login?error=<code>`, failed links to `/profile?error=<code>`.

## Notes

- The account app has no tables of its own. One exception writes to `auth.users` directly: the name change on `/profile`, because `@soroi/auth` has no call for it.
- Leaving or deleting the active workspace moves the session to the person's next workspace, or to `/welcome` when there is none.

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md). There, `node .output/create-user.cjs <email>` makes the first owner, because sign-up needs e-mail.
