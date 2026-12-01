# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Marketing is lean on purpose: posts, AI designs and copies, picking, variants, export in every size, tracked links and MCP. Publishing to social networks, the Google Ads API, scheduling and traffic charts need a decision in TSC-330 first.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`. Shared types and schemas live next to the feature (`designs/spec.ts`, `copies/copy.ts`, `posts/post-request.ts`).
- Page data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects.

## Design rules

- A design is a `DesignSpec`, never pixels. `PostCanvas` renders it at any size with container query units (`cqmin`, `cqh`), so a preview and a 1080x1920 export look the same.
- The layout depends on the shape of the size (`shapeOf`): banner, wide, square, tall. Change `PostCanvas`, `BannerCanvas` and `PostDecor` together and check every size on the export page.
- Every spec and copy goes through `normalizeSpec` / `normalizeCopy` before it is saved. They fix colors, contrast (3:1) and lengths an agent gets wrong.
- `DESIGN_GUIDE` is what agents read with the MCP `get_design_guide` tool. Update it when the spec changes.
- Export runs in the browser (`modern-screenshot` + `fflate`). Design fonts are self-hosted with fontsource and imported in `styles.css`.

## Data rules

- Tables live in the Postgres schema `marketing` of the shared `soroi` database. Migrations go to `drizzle.__marketing_migrations`.
- Posts belong to the workspace. Every member reads and edits every post. MCP tokens act as their owner in one workspace.
- Marketing never calls a model and has no API key (see the repo CLAUDE.md). AI buttons write `post.request`; the team's agent reads it with `list_requests` and answers over MCP.
- `addDesigns` / `addCopies` close the request they answer. A first-round request closes when the post has designs and copies. A new request replaces the open one.
- `designs/samples.ts` is sample data for the seed and the tests only.
