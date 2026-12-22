# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Slides makes professional decks from slide kinds (KAA-86). Nobody places or styles anything: the layouts do. Keep it lean: no free canvas, templates gallery, transition menu, clip art, theme gallery or AI buttons. A deck's look is light or dark plus one accent. Slides is web only: no desktop or phone app. A drawing or whiteboard app is a separate app.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`. `features/decks/deck.ts` (the slide model and ops) and `features/decks/rules.ts` (the checks) are shared by the browser, the server and the MCP tools.
- `features/slides` renders slides, `features/editor` edits them, `features/present` presents them.
- Deck data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. The only fetching in effects is the editor's save and poll loop (`use-deck-sync.ts`).

## Slide rules

- A slide is 1920x1080. `.slide-box` is a size container and `--u` is one slide pixel, so slides scale without JavaScript. Use `u(n)` from `parts.ts` for lengths in layouts.
- Type scale 88/56/36/28/22, Geist, 120 px side margins. Charts are SVG with a 1680 wide viewBox and direct labels; one highlight in the accent, the rest grey.
- `data-match` marks text the presenter glides to its new place when the next slide has the same words. `data-field` names the panel field a click on the slide focuses.
- Builds: `buildSteps` counts clicks per slide; layouts hide items with `built()`.

## Data rules

- Tables live in the Postgres schema `slides` of the shared `soroi` database. Migrations go to `drizzle.__slides_migrations`.
- Decks belong to the workspace. Every member reads and edits every deck.
- `deck.slides` is the ordered list of slides. Changes are ops (`applyOp`): the editor queues them and the server applies them in one transaction. `deck.revision` goes up on every change; open editors poll `decks.changes` and put their unsent ops on top of the server's deck.
- `deck.text` is derived from the slides on every write. Never write it apart from them.
- The editor saves a slide only while it passes `slideSchema`; the panel says what is missing.
- MCP writes run `checkSlide` on the slides they write: "block" notes refuse the write, "advice" notes go back with the result. `get_design_guide` is fixed text. Slides runs no model.
- Pictures are rows in `slides.file`, served at `/files/<deck id>/<file id>` by a plain Nitro route without a login; the random id is the key. PNG, JPEG, GIF and WebP only; SVG can carry scripts. Agents may also give https links.
- Shared decks leave out speaker notes.
- Turning sharing off clears `shareId`. Turning it on again makes a new one, so an old link never comes back.
