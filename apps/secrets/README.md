# Kura

Shared secrets for a team, grouped by project. Each person has their own access, and one click takes all of it away. After a revoke, Kura lists the secrets that person could see, so you know what to rotate. Linear: TSC-323.

"Kura" (蔵, a storehouse for valuables) is a working name. Kura is not a personal password manager (that is TSC-309). People keep their own manager and copy secrets into it.

## Run it

Needs Node 24.7+ (`fnm use`), because `@kaaarel/auth` uses the built-in argon2id.

```sh
pnpm install
pnpm db:local          # Postgres 18 on port 5441, data in ../../../.pgdata
pnpm db:migrate        # auth tables first, then Kura's
pnpm db:migrate:test
pnpm seed              # wipes the Acme workspace, then adds 5 people and 3 projects
pnpm dev               # http://localhost:3085
```

Every seeded user has the password `kura-demo-2026`:

| E-mail             | Role   | Access                                                                      |
| ------------------ | ------ | --------------------------------------------------------------------------- |
| `mari@kura.test`   | owner  | edits every project                                                         |
| `dev@kura.test`    | admin  | edits Shop backend and Marketing site, no access to Mobile app              |
| `jaan@kura.test`   | member | edits Shop backend                                                          |
| `liis@kura.test`   | member | reads Marketing site                                                        |
| `peeter@kura.test` | left   | read Shop backend until 2 days ago. His unchanged secrets wait on `/rotate` |

`/auth/dev` signs in as `DEV_LOGIN` without a password.

## How it works

- **Projects and grants.** A workspace (from `@kaaarel/auth`) holds projects. Each project grants access per person: read or edit. Joining the workspace gives no secrets. Owners and admins manage grants, but they read a project's secrets only with their own grant.
- **Secrets.** Four kinds: login, API key, env file, note. Name, URL and username show in lists. The other fields are sealed and need a reveal. Every reveal, copy and export goes to the activity log.
- **Encryption.** AES-256-GCM. Each project has its own data key, sealed with `VAULT_KEY`. Each sealed value is bound to its row, so a ciphertext copied to another row does not open. The server can read secrets: this is not end-to-end encryption yet.
- **Revoke.** Per project (Access tab), or all at once on a person's page. "Revoke all access" ends every grant, removes the person from the workspace (auth also deletes their API tokens there) and ends the share links they made.
- **Rotation.** A secret is on the rotation list when it existed before a revoke and its hidden value has not changed since. Saving a new value clears it. "No rotation needed" dismisses it for that revoke. Secrets the person opened come first.
- **Copy into your own manager.** Copy buttons, ⌘K (Enter copies, Shift+Enter opens), and a CSV export in the 1Password or Bitwarden import format.
- **Share links.** For someone outside the project. The server seals a copy with a new key and puts the key in the link's `#fragment`, which browsers do not send. The recipient's browser opens it with WebCrypto. Links expire after 1 hour to 7 days, or after 1 to 5 views.

## Not done yet

- Login through the suite's central login service (TSC-321). Kura signs people in itself for now.
- End-to-end encryption, so the server cannot read secrets.
- A CLI and API tokens (`kura run -- pnpm dev` to inject an env file).
- Real e-mail. Invites and verification links print to the dev server console.
