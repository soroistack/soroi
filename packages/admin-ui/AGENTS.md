# AGENTS.md

Workspace for `@kaarel/admin-ui` (Linear TSC-319). `packages/admin-ui` is the package. `apps/playground` builds the designed screens from it. `design/` holds the FigCraft file and token exports.

## Before you finish

Run `pnpm typecheck`. Check the changed screens in the playground (`pnpm dev`, port 5320) in light and dark.

## Package rules

- One React component per `.tsx` file. Other files are kebab-case `.ts`.
- Group by area: `shell/`, `page/`, `table/`, `forms/`, `overlays/`, … No `utils`, `helpers` or `lib`.
- Plain functions. No classes.
- Prefer data props (`items`, `options`, `columns`) over compound components. Agents fill arrays more reliably than they nest parts.
- Colours, radius and fonts come only from the tokens in `src/theme/styles.css`. No hex values in components. No arbitrary Tailwind sizes; add a named token instead.
- Links go through `AdminLink`, so the app's router handles them.
- Render the same markup on the server and the client. No layout measured in JS.
- When a prop changes, update `llms.txt` too.
