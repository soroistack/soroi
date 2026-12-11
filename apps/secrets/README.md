# Soroi Secrets

A password manager for people and teams, end-to-end encrypted. Each person has a personal vault, and a workspace has team vaults with access per person. After a revoke, Secrets lists the items that person could open, so you know what to rotate. Linear: TSC-323.

The format and the sync contract are in `packages/secrets-crypto/SPEC.md`. The desktop app lives in `soroi-desktop`, the phone app in `apps/secrets-mobile`.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account for login.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "secrets" schema
pnpm db:migrate:test
pnpm seed              # wipes Secrets data in Acme, then adds 3 team vaults, personal vaults and keys
pnpm dev               # http://secrets.soroi.localhost:3086
```

People come from the account seed (`pnpm seed` in `apps/account`). Their login password is `soroi-demo-2026`. Every vault unlocks with the master password `correct horse battery staple` and the person's secret key, which `pnpm seed` prints. The secret keys stay the same after a reseed.

| E-mail              | Role   | Access                                                                    |
| ------------------- | ------ | ------------------------------------------------------------------------- |
| `mari@soroi.test`   | owner  | edits every vault                                                         |
| `dev@soroi.test`    | admin  | edits Shop backend and Marketing site, no access to Mobile app            |
| `jaan@soroi.test`   | member | edits Shop backend                                                        |
| `liis@soroi.test`   | member | reads Marketing site                                                      |
| `peeter@soroi.test` | left   | read Shop backend until 2 days ago. His unchanged items wait on `/rotate` |

## How it works

- **Keys.** The first visit makes the account keys in the browser, sealed with the master password and a secret key. The recovery kit holds the secret key and a recovery code. The server stores only ciphertext and public keys.
- **Vaults.** Each vault has its own key, sealed to every member. Items are versioned: every change, trash and restore is a new version.
- **Revoke.** Per vault (Access tab), or all at once on a person's page. It ends the person's key grants and share links. A member who can edit then makes a new vault key.
- **Rotation.** An item is on the rotation list when it existed before a revoke and its value has not changed since. "No rotation needed" keeps it for that revoke. Items the person opened come first.
- **Share links.** For someone without access. The browser seals a copy with a new key and puts the key in the link's `#fragment`, which browsers do not send. Links expire after 1 hour to 7 days, or after 1 to 5 views.
- **Devices.** The desktop and phone apps connect on `/desktop` and `/mobile` and show on `/devices`. Removing a device ends its token.
- **Agents.** MCP tools through Soroi Account. Agents never see values. Searches and changes go to an unlocked device of the person, which asks before a change.
- **Backup.** A backup file from the Personal page opens without the server.

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
