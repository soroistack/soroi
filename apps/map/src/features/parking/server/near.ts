import type { LngLat } from "@soroi/map-nav";
import type { ParkingLot } from "~/features/parking/parking-lot";
import { sql } from "drizzle-orm";
import { db } from "~/platform/db";

type Row = {
  id: string;
  name: string;
  kind: string;
  fee: string;
  capacity: number | null;
  access: string;
  lng: number;
  lat: number;
  distance: number;
};

/**
 * Parking lots within `radius` metres of a point, nearest first. Tiny lots of a few spaces
 * come after bigger ones at about the same distance, since they are often full.
 */
export async function parkingNear(
  [lng, lat]: LngLat,
  { radius = 1200, limit = 8 }: { radius?: number; limit?: number } = {},
): Promise<ParkingLot[]> {
  const dLat = radius / 111_320;
  const dLng = dLat / Math.cos((lat * Math.PI) / 180);
  const result = await db.execute<Row>(sql`
    select * from (
      select id, name, kind, fee, capacity, access, lng, lat,
        111320 * sqrt(power(lat - ${lat}, 2) + power((lng - ${lng}) * cos(radians(${lat})), 2)) as distance
      from map.parking
      where lat between ${lat - dLat} and ${lat + dLat}
        and lng between ${lng - dLng} and ${lng + dLng}
    ) near
    order by distance + case when capacity is not null and capacity < 5 then 150 else 0 end
    limit ${limit}
  `);
  return result.rows
    .filter((row) => row.distance <= radius)
    .map((row) => ({
      id: row.id,
      name: row.name,
      kind: row.kind,
      fee: row.fee === "yes" || row.fee === "no" ? row.fee : "",
      capacity: row.capacity,
      customersOnly: row.access === "customers",
      position: [row.lng, row.lat],
      distance: Math.round(row.distance),
    }));
}
