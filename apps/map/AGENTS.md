# AGENTS.md

Rules the code does not show. Soroi Map is a public web map with search and routes that take live traffic into account. The stack follows the other Soroi apps (TanStack Start, Drizzle on Postgres, oxlint/oxfmt, vitest), without tRPC: the map is public, so it uses server functions and a small JSON API. The phone app in `apps/map-mobile` shows this app's `/embed` page and calls the same API.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass. Run `pnpm test` in `packages/map-nav` when you change it.

## Scope

KAA-51. The map shows the whole world; search, routes and full detail cover Estonia first. No external map services at run time: tiles, fonts, search and routing are our own. The only outside calls at run time are the open traffic feeds. Accounts are optional; nothing on the map needs a login.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`.
- Navigation logic shared with the phone app (route prep, progress, prompts, voice texts, the WebView bridge) lives in `packages/map-nav`. It is plain TypeScript with no DOM or React Native imports.
- MapLibre is loaded with a dynamic import in `MapCanvas`, because it needs `window`.

## Data

`pnpm data:download` gets the OSM extract and its outline (Geofabrik `.poly`), the Natural Earth world files (public domain, `data/world/`) and the fonts into `data/` (`MAP_DATA_DIR`). `data/` is not in git. No Java and no routing server: our Rust builder (`builder/`, needs cargo) makes both data files, and the app routes in its own process.

- `pnpm data:tiles` makes `data/estonia.pmtiles` in about 20 s. Layer and class names follow OpenMapTiles, plus an `earth` layer: land comes from `natural=coastline`, and the style's background is the sea. `/tiles/:z/:x/:y` serves z/x/y tiles from it, so clients need no PMTiles code. Without the file the route answers 503. The server opens a rebuilt file within 10 s.
- `pnpm data:tiles` also makes `data/world.pmtiles` (`MAP_WORLD_TILES`, about 20 MB in 4 s, zoom 0 to 8) from Natural Earth: land, lakes, rivers, borders, main roads, cities and country names, in the same layers and classes. `/world-tiles/:z/:x/:y` serves it. MapLibre overzooms it past 8, so other countries stay coarse up close.
- The style draws the world tiles first. From zoom 6 the region tiles load: their `coverage` layer (the `.poly` outline) paints sea colour over the world tiles, then the region draws on top. The builder cuts region land and sea to the outline (`builder/src/outline.rs`); without that, the box the coastline closes along would paint over the neighbours. World layers in the style are copies of the region layers (`worldLayer` in `map-style.ts`) without their `minzoom`, since Natural Earth gives each feature its own.
- The builder keeps only what the style draws. A new style layer or class needs a change in `builder/src/features.rs` and a rebuild. Run `cargo test` and `cargo clippy` in `builder/` when you change it.
- `pnpm data:routing` makes `data/estonia.graph` (`MAP_GRAPH`) in about 5 s: junctions, roads with speed and access per mode and direction, posted limits, turn restrictions, ferries and car barriers. Speeds and access rules live in `builder/src/graph.rs`.
- `pnpm data:places` fills `map.place` and `map.parking` from the extract. Run it again after a new download. Parking keeps public `amenity=parking` lots only (no private, residents or garage boxes).
- `MAP_REGION` picks another Geofabrik region. All three builds follow it. Default car speeds and the "EE:urban" style limits in `graph.rs` are Estonian.

## Routing

- `routing/server/graph.ts` loads the graph into typed arrays on the first route request (about 1 s) and again within 10 s after a rebuild. Without the file routes answer "Routing is offline".
- `search.ts` is A* over directed edges, so turn restrictions, the U-turn ban and turn costs work. Costs are seconds; traffic and alternative penalties only add cost, so the estimate stays safe.
- Alternatives: the roads of earlier routes cost 1.6 times more each round. A new route counts when it is at most 35% slower and shares under 70% of its length. A long trip with alternatives takes about 3 s; one search under 1 s.
- Trip times: `departAt` or `arriveBy` (ISO). Live flow counts only when the trip starts within 30 minutes of now. Later trips use the road events that still hold then. `arriveBy` plans at the arrival time, then again with live traffic if the start falls in that window. Every route carries `departure` and `arrival` (ms).
- Parking is a client choice, not a router feature: the car route goes to the lot (`/api/parking`, `parkingNear`), and a separate foot route goes from the lot to the destination. With `arriveBy` the client subtracts the walk first.
- The JSON route is `src/routes/api.[route].ts`. A file named `api.route.ts` makes `/api` a layout in TanStack and the route answers on `/api` instead.
- `maneuvers.ts` makes the turn steps from bearings, street names, roundabouts and slip roads. Keep the `NavRoute` shape: the web map, the phone app and `packages/map-nav` read it.

## Search

- `map.place` uses `pg_trgm` (`word_similarity`). `normalize.ts` drops diacritics and shortens street words (maantee → mnt). Use it for both stored and searched text.
- `rank` decides ties: cities over villages, real places over stops and benches. Change ranks in `scripts/data/places.ts` and import again.
- Only nodes and ways are imported. Places that exist only as relations (some parks, lakes) are missing.

## Traffic

- `traffic/server/state.ts` keeps the live picture in memory on `globalThis`, one copy per process. Nothing is stored. The first traffic or route request starts the feeds. `TRAFFIC_FEEDS=off` stops them (tests).
- Road events come from Tark Tee ArcGIS layers: restrictions, Tallinn street works and speed cameras.
- Flow comes from probes: Tallinn bus GPS (`gps.txt`, every 10 s) and the phone app's opt-in "Share my speed". A 60 s window of one vehicle is map-matched on our graph (`matching.ts`: each fix to its nearest car road, joined by the fastest path). Its speed is compared with the free-flow time on the matched road. Buses stop at stops, so their ratio is divided by 0.75.
- A road piece (about 40 m, one direction) is slow or jammed only when two vehicles saw it in the last 15 minutes. One slow bus is not traffic.
- The map does not draw traffic (the owner's choice). Routes see it through `traffic-model.ts`: closures, jams, slow roads and speed limits become a cost factor per road direction, in proportion to how much of the road they cover. Do not use the Tark Tee Waze layer: it is Waze data with Waze terms.
- More sources and other countries: `docs/traffic-sources.md`.

## Data rules

- Tables live in the Postgres schema `map` of the shared `soroi` database. Migrations go to `drizzle.__map_migrations`. `pg_trgm` must exist in the database (`ops/launch/roles.sql`).
- `map.saved_place` holds home and work per account (`user_id`), not per workspace. Signed-out people cannot save. The phone app has no sign-in and keeps them in its own storage.
- Phone probes carry a random drive id per drive, never a user id. The server keeps fixes at most 5 minutes old, and only in memory.
- `Permissions-Policy` allows `geolocation=(self)` here (`server-plugins/map-headers.ts`). The other Soroi apps deny it.

## MCP

`/mcp` serves read-only tools `search_places` and `plan_route` with Account's relay token, like the other apps. `plan_route` takes an optional `departAt` or `arriveBy` and returns a `directionsUrl` that opens the route on the map.
