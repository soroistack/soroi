# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Soroi Posts is lean on purpose: posts, designs and copies, picking, the hand editor, design languages, export in every size, tracked links and MCP. Publishing to social networks, the Google Ads API, scheduling and traffic charts need a decision in TSC-330 first.

## AI

- No model calls, no API keys, no AI buttons (see the repo CLAUDE.md). The user asks their own agent; it works through the MCP tools in `features/mcp`.
- Where AI helps, the UI shows a prompt to copy (`posts/agent-prompts.ts`). Prompts name the post by title and id.
- Pages poll (`use-post.ts`), so the agent's changes show without a reload. The editor keeps its own drafts and is not overwritten by the poll.
- The MCP tools move to the global Soroi MCP later (TSC-328). Do not add OAuth here.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`. Shared types and schemas live next to the feature (`designs/spec.ts`, `designs/adjust.ts`, `copies/copy.ts`).
- Page data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects.

## Design rules

- A design is a `DesignSpec`, never pixels. `PostCanvas` renders it at any size with container query units (`cqmin`, `cqh`), so a preview and a 1080x1920 export look the same.
- The layout depends on the shape of the size (`shapeOf`): banner, wide, square, tall. Change `PostCanvas`, `CardCanvas`, `BannerCanvas` and `PostDecor` together and check every size on the export page.
- Every element a person can edit has `data-block` and takes `adjust` through `adj(block)`. The editor finds blocks by that attribute. Put the adjust style after any `display` of the element, or hiding fails.
- `spec.adjust` keys are `all` or a format id; a format's own edit wins. Pass `formatId` to `PostCanvas` where the format is known: 1080x1080 is both Instagram and Facebook.
- Every spec and copy goes through `normalizeSpec` / `normalizeCopy` before it is saved. They fix colors, contrast (3:1), lengths and hand edits.
- `DESIGN_GUIDE` is what agents read with the MCP `get_design_guide` tool. Update it when the spec changes.
- Export runs in the browser (`modern-screenshot` + `fflate`). Design fonts are self-hosted with fontsource and imported in `styles.css`.

## Data rules

- Tables live in the Postgres schema `posts` of the shared `soroi` database. Migrations go to `drizzle.__posts_migrations`.
- Posts and design languages belong to the workspace. Every member reads and edits every post. MCP tokens act as their owner in one workspace.
- A design language applies at render time (`applyLanguage`), so editing it restyles its posts. Deleting it frees its posts.
- `designs/samples.ts` and `scripts/examples.ts` are sample data for the seed and the tests only. The repo is public: examples use fictional brands.
