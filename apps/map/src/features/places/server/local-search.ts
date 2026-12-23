import type { PlaceResult } from "~/features/places/place-result";
import type { Place } from "~/features/places/server/schema";
import { sql } from "drizzle-orm";
import { normalizeSearch } from "~/features/places/normalize";
import { db } from "~/platform/db";

type Row = Place & { distance: number | null };

function toResult(row: Row): PlaceResult {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    address: row.address,
    area: row.area,
    position: [row.lng, row.lat],
    ...(row.distance === null ? {} : { distance: Math.round(row.distance) }),
  };
}

// Flat-earth metres between two points. Good enough to rank places within a country.
function distanceSql(near: [number, number]) {
  const [lng, lat] = near;
  return sql`(111320 * sqrt(power(${sql.raw("lat")} - ${lat}, 2) + power((${sql.raw("lng")} - ${lng}) * cos(radians(${lat})), 2)))`;
}

/**
 * Places in the local import (map.place) whose words match the query. Near a point, closer places rank higher:
 * each 25 km costs as much as one rank step. The whole query as a phrase wins over loose
 * word matches, so "parnu mnt 10" finds that address before a shop at "Pärnu mnt 102".
 */
export async function searchLocalPlaces(
  query: string,
  { near, limit = 8 }: { near?: [number, number]; limit?: number } = {},
): Promise<PlaceResult[]> {
  const q = normalizeSearch(query);
  if (q.length < 2) return [];
  const distance = near ? distanceSql(near) : sql`null::float8`;
  const proximity = near ? sql`least(${distance}, 300000) / 25000.0` : sql`0`;
  const result = await db.execute<Row>(sql`
    select id, name, kind, address, area, lng, lat, rank, search, ${distance} as distance
    from map.place
    where ${q} <% search
    order by word_similarity(${q}, search) * 20 + rank - ${proximity}
      + case when search like ${`${q}%`} then 6 else 0 end
      + case when ' ' || search || ' ' like ${`% ${q} %`} then 6 else 0 end desc,
      length(search)
    limit ${limit}
  `);
  return result.rows.map(toResult);
}

/** The best named thing at a point: an address, else a place, else a street. */
export async function reverseLocalPlace(
  position: [number, number],
  radius = 80,
): Promise<PlaceResult | null> {
  const [lng, lat] = position;
  const dLat = radius / 111_320;
  const dLng = dLat / Math.cos((lat * Math.PI) / 180);
  const distance = distanceSql(position);
  const result = await db.execute<Row>(sql`
    select id, name, kind, address, area, lng, lat, rank, search, ${distance} as distance
    from map.place
    where lat between ${lat - dLat} and ${lat + dLat}
      and lng between ${lng - dLng} and ${lng + dLng}
    order by ${distance} + case kind when 'address' then 0 when 'street' then 60 else 20 end
    limit 1
  `);
  const row = result.rows[0];
  return row ? toResult(row) : null;
}

export async function localPlaceById(id: string): Promise<PlaceResult | null> {
  const result = await db.execute<Row>(sql`
    select id, name, kind, address, area, lng, lat, rank, search, null::float8 as distance
    from map.place where id = ${id}
  `);
  const row = result.rows[0];
  return row ? toResult(row) : null;
}
