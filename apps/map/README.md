# Soroi Map

A world map with search and routes for car, bike and foot. It wraps open OpenStreetMap services: OpenFreeMap tiles in our own style, Photon search and FOSSGIS OSRM routes. In Estonia our own router plans instead, with live traffic, trip times and parking. The phone app is `apps/map-mobile`. Issue: KAA-51.

## Run it

Needs Node 24.7+ (`fnm use`), Rust (cargo) for the data builds, and the suite Postgres on port 5432. Login is optional: the map works signed out.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "map" schema (needs pg_trgm)
pnpm db:migrate:test
pnpm data:download     # OSM extract and fonts into data/
pnpm data:routing      # data/estonia.graph, the road graph (Rust builder in builder/)
pnpm data:places       # search index
pnpm dev               # http://map.soroi.localhost:3175
```

`pnpm data:build` runs the three data steps in a row. Without the graph, routes come from OSRM everywhere, without traffic. Our own routing runs inside the app: no Java and no routing server.

## What it does

- Search finds places, streets and addresses worldwide, nearest first. Right-click (long press on a phone) gives the address of a point and starts directions from or to it.
- Directions take up to 10 stops and show up to 3 routes, with the traffic delay. The URL keeps the stops, so a route can be shared.
- Routes outside Estonia come from OSRM, with alternatives and steps but no traffic.
- Estonian routes use road closures, speed limits and road works from Tark Tee, and slow roads from Tallinn bus GPS and the phone app. They go around closures and jams.
- The map shows slow roads and jams, and Tallinn buses and trams as they move. Settings has a switch for each.
- "Transit" plans trips in Estonia by bus, tram, train and ferry from the timetable, with the walks and changes.
- "Leave at" and "Arrive by" plan a trip for another time. Live jams count only for trips that start within 30 minutes.
- "Need parking" (car) lists public lots near the destination, nearest first. The car route ends at the chosen lot, and a dashed line shows the walk.
- Signed-in people save a home and a work place. They belong to the account, not a workspace. The phone app keeps its own on the phone.
- Agents search places and plan routes over MCP (`search_places`, `plan_route`).

## Data sources

| Data                   | Source                                  | Licence   |
| ---------------------- | --------------------------------------- | --------- |
| Map tiles              | OpenFreeMap (OpenMapTiles schema)       | ODbL      |
| Search                 | Photon (komoot), Nominatim for ids      | ODbL      |
| Routes abroad          | FOSSGIS OSRM (routing.openstreetmap.de) | ODbL      |
| Estonian roads, places | OpenStreetMap via Geofabrik             | ODbL      |
| Fonts                  | Protomaps basemaps-assets (Noto Sans)   | OFL       |
| Road events, cameras   | Transpordiamet Tark Tee                 | Open data |
| Bus positions          | Tallinn transport GPS feed              | Open data |
| Timetables             | Estonian GTFS (Remix)                   | Open data |

Other countries and more Estonian sources: `docs/traffic-sources.md`.

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
