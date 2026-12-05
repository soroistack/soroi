# Soroi Map

A world map with full OpenStreetMap detail for Estonia, and search and routes for car, bike and foot there that take live traffic into account. The rest of the world comes from Natural Earth at low detail. Tiles, fonts, search and routing run on our own server. The phone app is `apps/map-mobile`. Issue: KAA-51.

## Run it

Needs Node 24.7+ (`fnm use`), Rust (cargo) for the data builds, and the suite Postgres on port 5432. Login is optional: the map works signed out.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "map" schema (needs pg_trgm)
pnpm db:migrate:test
pnpm data:download     # OSM extract, its outline, Natural Earth and fonts into data/
pnpm data:tiles        # data/estonia.pmtiles + data/world.pmtiles, Rust builder in builder/
pnpm data:routing      # data/estonia.graph, the road graph
pnpm data:places       # search index
pnpm dev               # http://map.soroi.localhost:3175
```

`pnpm data:build` runs the four data steps in a row. Without tiles the map is empty; without the graph routes say "Routing is offline". Routing runs inside the app: no Java and no routing server.

## What it does

- Search finds places, streets and addresses, nearest first. Right-click (long press on a phone) gives the address of a point and starts directions from or to it.
- Directions take up to 10 stops and show up to 3 routes, with the traffic delay. The URL keeps the stops, so a route can be shared.
- Routes use road closures, speed limits and road works from Tark Tee, and slow roads from Tallinn bus GPS and the phone app. They go around closures and jams. The map does not draw the traffic.
- "Leave at" and "Arrive by" plan a trip for another time. Live jams count only for trips that start within 30 minutes.
- "Need parking" (car) lists public lots near the destination, nearest first. The car route ends at the chosen lot, and a dashed line shows the walk.
- Signed-in people save a home and a work place. They belong to the account, not a workspace. The phone app keeps its own on the phone.
- Agents search places and plan routes over MCP (`search_places`, `plan_route`).

## Data sources

| Data                 | Source                                | Licence   |
| -------------------- | ------------------------------------- | --------- |
| Map, places, roads   | OpenStreetMap via Geofabrik           | ODbL      |
| Fonts                | Protomaps basemaps-assets (Noto Sans) | OFL       |
| Road events, cameras | Transpordiamet Tark Tee               | Open data |
| Bus positions        | Tallinn transport GPS feed            | Open data |

Other countries and more Estonian sources: `docs/traffic-sources.md`.
