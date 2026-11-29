# Soroi

Dev tools behind one login: one account, one set of workspaces, and ⌘K to switch apps.

## Apps

| Folder | App | Status |
| --- | --- | --- |
| `apps/site` | soroi.dev landing page | first pass |
| `apps/git` | Soroi Git (was PlainGit) | v0.1.0 |
| `apps/deploy` | Soroi Deploy (was Dokkr) | in production |
| `apps/errors` | Soroi Errors (was Hibi) | demo |
| `apps/analytics` | Soroi Analytics (was Glance) | MVP |
| `apps/translate` | Soroi Translate (was Copydeck) | v1 |
| `apps/secrets` | Soroi Secrets (was Kura) | first pass |
| `apps/design` | Soroi Design (was Kata) | first pass |
| `apps/admin-playground` | Demo screens for `@soroi/admin-ui` (Acme shop, Rehviekspress admin) | dev only |

## Packages

| Folder | Package |
| --- | --- |
| `packages/auth` | `@kaaarel/auth`, login and sign-up for all apps |
| `packages/admin-ui` | `@soroi/admin-ui`, React components for admin panels |

Each app keeps its own `package.json`, lockfile and README for now. Run commands inside the app folder, for example `cd apps/deploy && pnpm dev`. The old names still appear inside the apps until the rebrand.
