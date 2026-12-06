# AGENTS.md

Rules the code does not show. The stack and structure follow Dokkr (`~/Code/dokkr/AGENTS.md`) and Copydeck.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Structure

- Feature folders: `src/features/<name>/{components,server}`, shared code in `<name>.ts`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes.
- `src/features/middleware/god-mode/` is a copy of the frontend-god-mode skill. Keep it the same as the skill; the formatter skips it. Design's own rules for agents go in `house-rules.md`.

## Data rules

- A prototype belongs to one Soroi workspace; every member may edit it. Other people get in only through a share link (`design.share`): opening it signed in adds a `design.guest` row with the link's access, so their agent reaches the prototype over MCP too. Turning a link off deletes the guests it brought in. Check access with `accessTo` / `optionAccess`; never look a prototype up by id alone.
- Every change to a prototype or its options goes through `service.ts`, which bumps `prototype.version` in the same transaction and publishes it on the live bus. Open pages refetch on that.
- Saves of an option send `baseVersion`. A save from an older version fails ("conflict") instead of overwriting an agent's or another person's newer HTML. Keep it that way for both the editor and `update_option`.
- `design.project`, `page`, `node`, `design_token`, `design_change` and `asset` are the old frame editor's tables (`features/legacy`). Nothing reads them. Removing that schema file makes the next `pnpm db:generate` drop them; ask the owner first.
- `/mcp` serves only Soroi Account's MCP relay. It accepts only a relay token (`relayClaimsFromRequest` from `@soroi/mcp`), answers `tools/list` and `tools/call` without `initialize`, and has no CORS. Read access does not register the write tools.
- Live updates are in-process (`live-bus.ts`). Running more than one server process needs Postgres LISTEN/NOTIFY first.

## Option HTML is untrusted

Options come from agents and from other people. They never run in Design's origin:

- Tweak mode loads the HTML with `srcdoc` and `sandbox="allow-same-origin"` without `allow-scripts`: Design edits the DOM, the page's own scripts never run. Never add `allow-scripts` to that frame.
- Preview uses `srcdoc` with `allow-scripts` and without `allow-same-origin`, so its scripts get an opaque origin.
- `/frame/<option>` serves the raw HTML with a CSP `sandbox` header, so it stays opaque even when opened in a tab. Thumbnails and share pages use it.

## Tweak mode

- `tweak-dom.ts` reads boxes and gaps, `tweak-history.ts` holds the undo steps (they keep live elements; a reload clears them), `use-tweak.ts` wires pointer and keys inside the frame. Design's own listeners do run in the script-free frame.
- Tweaks are inline styles and DOM moves only. Moves stay inside the same parent, so a drag never breaks the structure the agent wrote. There is no tool to add elements, on purpose.
- The saved HTML is the serialized frame document (`serializeDocument`), without the editor's work attributes.

## Data loading

Page data comes from route loaders (`ensureQueryData`) and renders on the server. Effects are only for browser APIs: the live EventSource, frame listeners, ResizeObserver and keyboard shortcuts.
