# Soroi site

The soroi.dev landing page: every app, ready ones in color, coming ones grayed out.

- `pnpm dev` runs on http://soroi.localhost:3080
- App list: `src/features/catalog/apps.ts`. Logos come from `@soroi/suite`.
- Log in and Create account link to the account app (`account.soroi.localhost:3075` locally). `VITE_SOROI_DOMAIN` sets the domain, default `soroi.localhost`.
- The naming analysis is in `docs/naming.md`.
