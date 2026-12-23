# AGENTS.md

Rules the code does not show. Soroi Map is a public web map with search and routes that take live traffic into account. The stack follows the other Soroi apps (TanStack Start, Drizzle on Postgres, oxlint/oxfmt, vitest), without tRPC: the map is public, so it uses server functions and a small JSON API. The phone app in `apps/map-mobile` shows this app's `/embed` page and calls the same API.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass. Run `pnpm test` in `packages/map-nav` when you change it.

## Scope

KAA-51. The map is a wrapper around open OpenStreetMap services, with our own style and navigation: tiles from OpenFreeMap, search from Photon, routes outside Estonia from FOSSGIS OSRM. In Estonia our own router plans with live traffic, and parking comes from our own import. All three services are free and keyless: keep calls few, send `MAP_USER_AGENT`, and never send user data. Accounts are optional; nothing on the map needs a login.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`.
- Navigation logic shared with the phone app (route prep, progress, prompts, voice texts, the WebView bridge) lives in `packages/map-nav`. It is plain TypeScript with no DOM or React Native imports.
- MapLibre is loaded with a dynamic import in `MapCanvas`, because it needs `window`.

## Data

`pnpm data:download` gets the OSM extract and the fonts into `data/` (`MAP_DATA_DIR`). `data/` is not in git. No Java and no routing server: our Rust builder (`builder/`, needs cargo) makes the road graph, and the app routes in its own process.

- Tiles: `map-style.ts` points at `https://tiles.openfreemap.org/planet` (OpenMapTiles schema) and draws it in Soroi colours. The background is land; the `water` layer is the sea. Labels use `name:latin`, countries `name:en`. Glyphs come from our `/fonts` route, because OpenFreeMap has no Noto Sans Medium.
- `pnpm data:routing` makes `data/estonia.graph` (`MAP_GRAPH`) in about 5 s: junctions, roads with speed and access per mode and direction, posted limits, turn restrictions, ferries and car barriers. Speeds and access rules live in `builder/src/graph.rs`.
- `pnpm data:places` writes `data/places.jsonl.gz` and `data/parking.jsonl.gz` from the extract, then loads them into `map.place` and `map.parking` (`--files-only` skips the load). Run it again after a new download. Parking keeps public `amenity=parking` lots only (no private, residents or garage boxes).
- Production: the Dockerfile builds the data on the image build machine (places take about 1.7 GB of memory there) and ships `data/` (fonts, graph, places files, about 65 MB) without the extract. The release command migrates, then loads the places files in batches (about 13 s, 160 MB). `map.data_import` keeps the files' SHA-256, so a release with the same data skips the load. New OSM data comes with the next image build. Geofabrik refuses GitHub's builders, so the build falls back to `MAP_OSM_MIRROR`: the `map-data` release of this repository holds a copy of the extract. Refresh it after `pnpm data:download --fresh` with `gh release upload map-data data/estonia-latest.osm.pbf --clobber`.
- `MAP_REGION` picks another Geofabrik region. Both builds follow it. Default car speeds and the "EE:urban" style limits in `graph.rs` are Estonian.

## Routing

- `planRoutes` uses our graph when every point snaps to it. Otherwise (a point abroad, or no graph file) it asks FOSSGIS OSRM (`osrm.ts`) and turns the answer into a `NavRoute`: same maneuver words, no speed limits, cameras or traffic, trip times from `departAt` or `arriveBy`. When OSRM does not answer, routes say "Routing is offline".
- `routing/server/graph.ts` loads the graph into typed arrays on the first route request (about 1 s) and again within 10 s after a rebuild. Run `cargo test` and `cargo clippy` in `builder/` when you change the builder.
- `search.ts` is A* over directed edges, so turn restrictions, the U-turn ban and turn costs work. Costs are seconds; traffic and alternative penalties only add cost, so the estimate stays safe.
- Alternatives: the roads of earlier routes cost 1.6 times more each round. A new route counts when it is at most 35% slower and shares under 70% of its length. A long trip with alternatives takes about 3 s; one search under 1 s.
- Trip times: `departAt` or `arriveBy` (ISO). Live flow counts only when the trip starts within 30 minutes of now. Later trips use the road events that still hold then. `arriveBy` plans at the arrival time, then again with live traffic if the start falls in that window. Every route carries `departure` and `arrival` (ms).
- Trip times have spare time: a route of 5 minutes or more gets 20% extra, at most 3 minutes (`withSpare` in `plan.ts`), so people arrive a little early. Free flow gets the same extra, so the traffic delay does not change.
- Parking is a client choice and Estonia only, not a router feature: the car route goes to the lot (`/api/parking`, `parkingNear`), and a separate foot route goes from the lot to the destination. With `arriveBy` the client subtracts the walk first.
- The JSON route is `src/routes/api.[route].ts`. A file named `api.route.ts` makes `/api` a layout in TanStack and the route answers on `/api` instead.
- `maneuvers.ts` makes the turn steps from bearings, street names, roundabouts and slip roads. Keep the `NavRoute` shape: the web map, the phone app and `packages/map-nav` read it.

## Search

- `places/server/search.ts` asks Photon first (`lang=en`, biased to `near`, then re-ranked by distance) and keeps results in memory, 10 minutes per query. When Photon fails or finds nothing, the local import answers. Ids are the OSM type letter and id (`n123`, `w456`, `r789`), the same as the local ones. `placeById` tries the local import, then the memory, then Nominatim lookup (at most one call per second). Reverse uses the local import, then Photon.
- The local import, `map.place`, uses `pg_trgm` (`word_similarity`). `normalize.ts` drops diacritics and shortens street words (maantee → mnt). Use it for both stored and searched text.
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
- Map ignores workspaces: the header has no workspace switcher, and MCP calls read only the person. `map.saved_place` holds home and work per account (`user_id`), not per workspace. Signed-out people cannot save. The phone app has no sign-in and keeps them in its own storage.
- Phone probes carry a random drive id per drive, never a user id. The server keeps fixes at most 5 minutes old, and only in memory.
- `Permissions-Policy` allows `geolocation=(self)` here (`server-plugins/map-headers.ts`). The other Soroi apps deny it.

## Soroi Find

KAA-113. Map also holds the server part of the Soroi Find phone app (`apps/find-mobile`): people share their live location with people they pick. Code: `src/features/find`, `src/features/connect`, routes `/api/find/$`, `/mobile`, `/api/connect/token` and `/share/$code`.

- Unlike the map, Find needs an account. The phone signs in with PKCE like Split (`/mobile`, then `POST /api/connect/token`) and gets a Map API token (`mf_…`, scope `find`, no workspace). `/api/find/…` refuses tokens without the `find` scope and browser sessions. The one-time code goes only to `soroifind://connect`.
- `map.location_share` holds one row per direction (owner, viewer). `map.share_invite` holds one-time invite links (SHA-256 of the code, 7 days). `map.live_location` holds the newest fix and the phone's push token per person. No history. The stored fix goes when the person pauses, signs out or removes the last viewer, and after a week without word from the phone (`KEEP_MS`). Nothing is stored while nobody may see it. Removing a viewer also cancels the owner's open invite links.
- Positions must not reach logs, Soroi Errors or Analytics: `handleFind` replaces database errors (Drizzle puts the query values in the message), and `client.tsx` starts no telemetry on `/share/…`, because the path holds the code.
- Names and e-mails come from `auth.users` (read only, `find/server/auth-tables.ts`).
- `POST /api/find/look` is the viewer's poll. Phones whose fix is older than `FRESH_MS` get a silent push through the Expo push service (`push.ts`, only `{ type: "fix" }`), at most once per `PING_GAP_MS`. No pushes in tests.
- The embed map draws people from the `people` bridge message (`setPeople` in `map-controller.ts`) and sends `person` when one is tapped.

## MCP

`/mcp` serves read-only tools `search_places` and `plan_route` with Account's relay token, like the other apps. `plan_route` takes an optional `departAt` or `arriveBy` and returns a `directionsUrl` that opens the route on the map.
