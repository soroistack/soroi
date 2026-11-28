# Suite landing (TSC-321)

The landing page for the dev apps suite: every app, ready ones in color, coming ones grayed out.
"Yorozu" is a working name. Change it in `src/features/brand/brand.ts` only.

- `pnpm dev` runs on http://localhost:3080
- App list: `src/features/catalog/apps.ts`. Logos of ready apps are in `public/apps/`, copied from each app.
- Same stack and tokens as Dokkr, PlainGit, Copydeck, Hibi and Glance (TanStack Start, Tailwind 4, Unbounded, Instrument Sans, JetBrains Mono).
- `/sign-in` and `/sign-up` are not built yet. They belong to the central login service (next step of TSC-321).
