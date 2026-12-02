# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Soroi Posts is lean on purpose: posts, designs and copies, picking, the canvas editor, design languages and post types, export in every size, tracked links and MCP. Publishing to social networks, the Google Ads API, scheduling and traffic charts need a decision in TSC-330 first.

## AI

- No model calls, no API keys, no AI buttons (see the repo CLAUDE.md). The user asks their own agent; it works through the MCP tools in `features/mcp`.
- Where AI helps, the UI shows a prompt to copy (`posts/agent-prompts.ts`). Prompts name the post by title and id.
- Pages poll (`use-post.ts`), so the agent's changes show without a reload. The editor keeps its own drafts and is not overwritten by the poll.
- `/mcp` serves only Soroi Account's MCP relay (`account.soroi.dev/mcp`). It accepts only a relay token (`relayClaimsFromRequest` from `@soroi/mcp`), answers `tools/list` and `tools/call` without `initialize`, and has no CORS. Read access does not register the tools with `write: true`, so they are neither listed nor callable. No OAuth, MCP tokens or connect page here; links go to Account's `/agents` page.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`. Shared types and schemas live next to the feature (`designs/spec.ts`, `designs/layout.ts`, `copies/copy.ts`).
- Page data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects.

## Design rules

- A design is a `DesignSpec`: a free canvas of text and shape elements, back to front, in main-size pixels (`spec.base`, 1080x1350 by default). No fixed layouts or templates: an agent or a person places every element.
- Colors, fonts and corners may be tokens (`$accent`, `$headline`, `$radius`). They resolve at render time from the design language (`designs/tokens.ts`). Text with a `bind` shows a field of the picked copy, the post brand or the language footer (`designs/bind.ts`).
- Other sizes are laid out automatically (`autoFit` in `designs/layout.ts`: scale to fit, centered) until someone moves an element there. Then that size keeps its own frames in `spec.sizes[formatId]`. Text sizes, corners and outlines scale with the size.
- `PostCanvas` renders a spec at any size with container query units (`cqw`, `cqh`), so a preview and a 1080x1920 export look the same. Every element has `data-node`: the editor measures elements through it.
- The editor snaps to page edges, centers, other elements and equal gaps (`designs/snap.ts`). Snapping and editor operations are pure functions with tests. Keep React components thin.
- Post types (`features/post-types`) are designs saved as starting points for a brand. They are optional: "Start a design" always offers a blank canvas.
- Undo and redo live on the server (`posts/server/history.ts`, table `design_step`), so they outlive the editor page. Every change to a design goes through `editDesign`: the editor's saves, with the copy text they change, and the agent's `update_design`. A design keeps 50 undo steps.
- Every spec and copy goes through `normalizeSpec` / `normalizeCopy` before it is saved. They fill ids, clamp positions and drop frames of missing elements.
- `DESIGN_GUIDE` is what agents read with the MCP `get_design_guide` tool. Update it when the spec changes.
- Export runs in the browser (`modern-screenshot` + `fflate`). Design fonts are self-hosted with fontsource and imported in `styles.css`.

## Data rules

- Tables live in the Postgres schema `posts` of the shared `soroi` database. Migrations go to `drizzle.__posts_migrations`.
- Posts and design languages belong to the workspace. Every member reads and edits every post. An MCP call acts as the person in the workspace of its relay token.
- A design language applies at render time through tokens, so editing it restyles its posts. Deleting it frees its posts and makes its post types shared.
- `designs/samples.ts` and `scripts/examples.ts` are sample data for the seed and the tests only. The repo is public: examples use fictional brands.
