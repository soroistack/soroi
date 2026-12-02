# AGENTS.md

Rules the code does not show. The stack and structure follow Dokkr (`~/Code/dokkr/AGENTS.md`) and Copydeck.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass. Ask before every commit.

## Structure

- Feature folders: `src/features/<name>/{components,server}`, shared code in `<name>.ts`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes.
- `src/features/middleware/god-mode/` is a copy of the frontend-god-mode skill. Keep it the same as the skill; the formatter skips it. Kata's own rules go in `house-rules.md`.

## Data rules

- Every write to pages, nodes and tokens goes through `applyOps` (`features/design/server/apply-ops.ts`). It checks the whole batch, writes it in one transaction, bumps `project.version` and logs a `design_change`. Never write those tables anywhere else.
- `applyOpsLocally` (`features/design/apply-local.ts`) is the same ops in memory. The editor uses it for instant edits and undo; MCP uses it to lint a write before it is saved. Keep both in step when you add an op.
- `/mcp` serves only Soroi Account's MCP relay. It accepts only a relay token (`relayClaimsFromRequest` from `@soroi/mcp`), answers `tools/list` and `tools/call` without `initialize`, and has no CORS. Read access does not register the write tools, so they are neither listed nor callable. Design has no MCP tokens or connect page of its own; links go to Account's `/agents` page.
- MCP writes go through `writeThroughMiddleware`. Errors from the design lint stop the write when the project has god mode on. Unknown tokens always stop it.
- The canvas (`node-style.ts`) and codegen (`codegen.ts`) follow the same layout rules. Change both together, or the canvas stops showing what the code does.
- Codegen uses native Tailwind v4 classes only. Raw colors are the one exception: they come out as `bg-[#hex]` and the overview offers to make them tokens.
- Node ids come from the client (12 lower-case letters and digits), so the editor draws a node before the save returns.
- Live updates are in-process (`live-bus.ts`). Running more than one server process needs Postgres LISTEN/NOTIFY first.
- Dev mode never edits. Gestures, shortcuts and the context menu check `mode` before any write.
- Keep the frontend god mode name out of the UI. Users see "team design rules" and "quality checks"; `project.god_mode` has no UI on purpose.
- Soroi Account signs people in (`@soroi/auth`, read-only here). Projects belong to the active Soroi workspace, and an MCP call acts in the workspace of its relay token: every member may edit its projects, nobody sees another workspace. `getProjectBySlug` takes the workspace id, so every lookup is scoped.
- Tables live in the `design` Postgres schema of the shared suite database, next to `auth`. User ids are Soroi uuids without foreign keys.

## Data loading

Page data comes from route loaders (`ensureQueryData`) and renders on the server. The editor store owns the document after the first render. Effects are only for browser APIs: the live EventSource, the wheel listener and keyboard shortcuts.
