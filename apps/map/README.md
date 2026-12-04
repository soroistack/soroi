# Soroi Map

A map of Estonia with search, routes for car, bike and foot, and live traffic. Tiles, fonts, search and routing run on our own server, from OpenStreetMap data. The phone app is `apps/map-mobile`. Issue: KAA-51.

## Run it

Needs Node 24.7+ (`fnm use`), Rust (cargo) for the tile build, Java 21+ for routing, and the suite Postgres on port 5432. Login is optional: the map works signed out.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "map" schema (needs pg_trgm)
pnpm db:migrate:test
pnpm data:download     # OSM extract, GraphHopper, fonts into data/
pnpm data:tiles        # data/estonia.pmtiles, Rust builder in builder/
pnpm data:routing      # GraphHopper graph
pnpm data:places       # search index
pnpm routing           # GraphHopper on localhost:8989, keep it running
pnpm dev               # http://map.soroi.localhost:3175
```

`pnpm data:build` runs the four data steps in a row. Without tiles the map is an empty grid; without `pnpm routing` routes say "Routing is offline".

## What it does

- Search finds places, streets and addresses, nearest first. Right-click (long press on a phone) gives the address of a point and starts directions from or to it.
- Directions take up to 10 stops and show up to 3 routes, with the traffic delay. The URL keeps the stops, so a route can be shared.
- Traffic shows road closures, speed limits, road works and speed cameras from Tark Tee, and slow roads from Tallinn bus GPS and the phone app. Routes go around closures and jams.
- "Preview drive" plays the route with turn prompts and voice, like the phone app.
- Agents search places and plan routes over MCP (`search_places`, `plan_route`).

## Data sources

| Data                 | Source                                | Licence   |
| -------------------- | ------------------------------------- | --------- |
| Map, places, roads   | OpenStreetMap via Geofabrik           | ODbL      |
| Fonts                | Protomaps basemaps-assets (Noto Sans) | OFL       |
| Road events, cameras | Transpordiamet Tark Tee               | Open data |
| Bus positions        | Tallinn transport GPS feed            | Open data |

Other countries and more Estonian sources: `docs/traffic-sources.md`.
