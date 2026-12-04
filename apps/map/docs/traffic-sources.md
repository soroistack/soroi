# Traffic sources

Open data that Soroi Map uses or can use for live traffic. "Checked" means we called the source on 2026-12-04 and it answered with current data. "Listed" means it comes from GraphHopper's [open-traffic-collection](https://github.com/graphhopper/open-traffic-collection) and nobody here has called it yet.

## Estonia: in use

| Source                                                                           | What                                                    | Key | State                                 |
| -------------------------------------------------------------------------------- | ------------------------------------------------------- | --- | ------------------------------------- |
| Tark Tee `restrictions_traffic/MapServer/1` (`tarktee.ee/tarktee/rest/services`) | Closures, one-way closures, speed limits on state roads | No  | Checked, in use, every 5 min          |
| Tark Tee `restrictions_tallinn/MapServer/0`                                      | Tallinn street works                                    | No  | Checked, in use, every 10 min         |
| Tark Tee `speed_cameras/MapServer/0`                                             | Fixed speed cameras with limit and direction            | No  | Checked, in use, every 12 h           |
| `transport.tallinn.ee/gps.txt`                                                   | Positions of Tallinn buses, trams and trolleys          | No  | Checked, in use for buses, every 10 s |
| Phone app "Share my speed"                                                       | Opt-in phone positions while driving, random drive id   | Own | In use                                |

## Estonia: later or not used

| Source                                                                                            | What                                                  | Why not now                                                                                                         |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Tark Tee DATEX II (`tarktee.transpordiamet.ee/api/v1/datex`: `/trafficData`, `/measurementSites`) | Counter stations on state roads, flow and maybe speed | Needs a free key from Transpordiamet (header `X-DATEX-API-KEY`). Register, then add `trafficData` as a flow source. |
| Tark Tee `detectors/MapServer/0`                                                                  | Same counters as ArcGIS                               | Newest reading was 2026-06-04: stale.                                                                               |
| Tark Tee `emergency_events`, `operative_info`, `detours`                                          | Accidents, operative notices, detours                 | Not yet read. Next candidates for road events.                                                                      |
| Tark Tee `waze` layer                                                                             | Waze reports                                          | Waze data under Waze terms. Never use it.                                                                           |
| Tram and trolley GPS in `gps.txt`                                                                 | Tram and trolley positions                            | Trams run on own tracks and say nothing about car traffic.                                                          |

## Other countries

EU countries publish road data through a National Access Point (NAP), mostly as DATEX II. Each new country needs its own reader; the flow store, the map matching and the route model stay the same.

| Country                                                               | Source                                                       | What                                             | Key                                   | State                                                        |
| --------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------ | ------------------------------------- | ------------------------------------------------------------ |
| Finland                                                               | Digitraffic `tie.digitraffic.fi/api/tms/v1/stations/data`    | TMS counter stations, 5 min values               | No (send a `Digitraffic-User` header) | Checked                                                      |
| Finland                                                               | Digitraffic road traffic (`digitraffic.fi/en/road-traffic/`) | Road works, incidents, weather cameras           | Not stated                            | Listed                                                       |
| Netherlands                                                           | NDW `opendata.ndw.nu`                                        | Measured flow, speed and travel times            | Not stated                            | Listed                                                       |
| Lithuania                                                             | `eismoinfo.lt` traffic intensity service                     | Real-time flow                                   | Not stated                            | Listed                                                       |
| Italy, Turin                                                          | `opendata.5t.torino.it/get_fdt`                              | Real-time flows                                  | Not stated                            | Listed                                                       |
| Spain, Madrid                                                         | `datos.madrid.es`                                            | Historical and real-time traffic                 | Not stated                            | Listed                                                       |
| Latvia                                                                | NAP                                                          | DATEX II                                         | Free account                          | Listed                                                       |
| Sweden, Norway, Poland, Austria, Czechia, Slovenia, England, Scotland | NAP or road agency APIs                                      | DATEX II                                         | Registration                          | Listed                                                       |
| Many                                                                  | NAPSPAN (`napspan.com`)                                      | One GeoJSON API over many NAPs, Estonia included | Not checked                           | Listed. Not used: we keep no outside dependency at run time. |

City bus GPS feeds (GTFS-Realtime vehicle positions) work like Tallinn's `gps.txt` anywhere: each new feed only needs a parser and a speed factor in `tracks.ts`.
