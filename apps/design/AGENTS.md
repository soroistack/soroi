# AGENTS.md

Rules the code does not show. The stack and structure follow Dokkr (`~/Code/dokkr/AGENTS.md`) and Copydeck.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Structure

- Feature folders: `src/features/<name>/{components,server}`, shared code in `<name>.ts`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes.
- `src/features/middleware/god-mode/` is a copy of the frontend-god-mode skill. Keep it the same as the skill; the formatter skips it. Design's own rules for agents go in `house-rules.md`.

## What Design is

A board of screens, like a Figma board. Agents make every screen over MCP; people only look, open screens full size, see each other's cursors and share. There is no editing in the web app and no prompt helpers, on purpose.

- In the code a board is still a `prototype` and a screen an `option`: the tables kept their names. `option.html` holds the screen's code (TS field `code`).
- A screen is a React module in TSX with a default export, styled with Tailwind v4. Components are shared modules of the board (`design.component`). `prototype.styles` is Tailwind CSS for every screen. Old screens are whole HTML files and still render (`isHtmlDocument`).
- Agents work locally and push the whole board with one `push_board`. Keep it that way: the server is small. `get_preview_harness` gives them a local preview that renders like Design does. Writes and `get_board` reads are rate limited per person (`rate-limit.ts`).
- `examples/kalda-board/` is a board folder like agents make. `pnpm seed` pushes it.

## Data rules

- A board belongs to one Soroi workspace; every member may change it through their agent. Other people get in only through a share link (`design.share`): opening it signed in adds a `design.guest` row with the link's access, so their agent reaches the board over MCP too. Turning a link off deletes the guests it brought in. Check access with `accessTo` / `screenAccess`; never look a board up by id alone.
- Every change goes through `service.ts`, which bumps `prototype.version` in the same transaction and publishes it on the live bus. A change to styles or components also bumps `componentsVersion`, so every frame reloads.
- A push is checked before it is saved (`push-check.ts`): every file compiles with Sucrase and every import is `react`, `react-dom` or a component of the board. On any error nothing is saved. `base_version` makes a push from an old version fail instead of overwriting someone else's push.
- `/mcp` serves only Soroi Account's MCP relay. It accepts only a relay token (`relayClaimsFromRequest` from `@soroi/mcp`), answers `tools/list` and `tools/call` without `initialize`, and has no CORS. Read access does not register the write tools.
- Live updates and cursors are in-process (`live-bus.ts`, `presence.ts`). Cursor posts check only the session key from the event stream, never the database. Running more than one server process needs Postgres LISTEN/NOTIFY first.

## Screen code is untrusted

Screens come from agents and from other people. They never run in Design's origin:

- `/frame/<screen>` compiles the screen and the board's components into one page (`frame-document.ts`) and serves it with a CSP `sandbox` header, so it has an opaque origin even when opened in a tab. With a share token it answers 404 to a top-level visit (`Sec-Fetch-Dest: document`), so a shared screen cannot pose as a page of Design. Iframes add `sandbox` without `allow-same-origin`.
- The page loads `/runtime/tailwind.js` (Tailwind's browser build) and `/runtime/react.js` (`src/features/frames/runtime/runtime.ts`: React, the module loader, the height report). `pnpm runtime` builds both into `public/runtime/`; `dev`, `build` and the Dockerfile run it. Bump `RUNTIME_VERSION` when the runtime changes.
- Frames post their height to the board with `postMessage`; the board checks `event.source` and asks again with `soroi:measure` after it hydrates.

## Data loading

Page data comes from route loaders (`ensureQueryData`) and renders on the server. Effects are only for browser APIs: the live EventSource, frame messages, wheel and gesture listeners, ResizeObserver and keyboard shortcuts.
