# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. The canvas is `@excalidraw/excalidraw`. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Slides is a slide deck app on an Excalidraw canvas (KAA-86). A plain drawing or whiteboard app is a separate app: no list of loose drawings here. Keep it lean: no templates gallery, transition menu, clip art, themes or AI buttons. Slides is web only: no desktop or phone app, and none for the drawing app either. Speaker notes and live cursors are open in KAA-86.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`. `features/decks/scene.ts` is shared by the browser, the server and the MCP tools.
- `features/canvas` is browser-only, because Excalidraw needs `window`. Pages load it with `lazy` inside `ClientOnly`. Never import it from a route or the server.
- Deck data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. The only fetching in effects is the editor's save and poll loop (`use-deck-sync.ts`).

## Scene rules

- A deck is one Excalidraw scene. Frames are the slides. `deck.slideOrder` holds frame ids in slide order; frames missing from it follow by position (`slideFrames`).
- Saves send only the elements that changed. The server merges by element id with Excalidraw's rule: higher `version` wins, a tie goes to the lower `versionNonce`. Deletes are `isDeleted` tombstones; the server drops them after a week.
- `deck.revision` goes up on every change. An open editor polls `decks.changes` with the revision it knows and merges new elements with `reconcileElements`.
- To change an element on the server, raise its `version` and set a new `versionNonce` (`bump`, `tombstone`). Otherwise open editors keep their own copy and save it back.
- Agents write skeletons: elements without `seed`, coordinates already absolute, `frameId` set. Only the browser can make full elements (it measures text), so `hydrateSkeletons` runs on every load and the next save stores the result. A label made from a skeleton gets the id `<container id>-label`, so two editors make the same one.
- `deck.text` is derived from the elements on every write. Never write it apart from them.
- Images are rows in `slides.file`, keyed by deck and Excalidraw file id, stored as data URLs. PNG, JPEG, GIF and WebP only; SVG can carry scripts.
- Slides stay white in dark mode, like a projector screen. The editor canvas follows the system theme.
- Excalidraw's fonts are copied to `public/fonts` by `scripts/copy-fonts.mjs` before dev and build, and `window.EXCALIDRAW_ASSET_PATH` points there. Xiaolai (CJK) still comes from the CDN.

## Data rules

- Tables live in the Postgres schema `slides` of the shared `soroi` database. Migrations go to `drizzle.__slides_migrations`.
- Decks belong to the workspace. Every member reads and edits every deck.
- Turning sharing off clears `shareId`. Turning it on again makes a new one, so an old link never comes back.
