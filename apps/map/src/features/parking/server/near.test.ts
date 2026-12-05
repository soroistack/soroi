import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parkingNear } from "~/features/parking/server/near";
import { db } from "~/platform/db";

// Test lots around Viru väljak, Tallinn. The ids start with "t" so real data stays.
const DEST = [24.7536, 59.4372] as const;
const LOTS = [
  ["t1", "Viru keskus", "underground", "yes", 800, DEST[0] + 0.002, DEST[1]],
  ["t2", "Tiny", "surface", "", 3, DEST[0] + 0.0012, DEST[1]],
  ["t3", "", "surface", "no", null, DEST[0], DEST[1] + 0.004],
  ["t4", "Far", "surface", "", null, DEST[0] + 0.05, DEST[1]],
] as const;

beforeAll(async () => {
  for (const [id, name, kind, fee, capacity, lng, lat] of LOTS)
    await db.execute(sql`
      insert into map.parking (id, name, kind, fee, capacity, access, lng, lat)
      values (${id}, ${name}, ${kind}, ${fee}, ${capacity}, '', ${lng}, ${lat})
      on conflict (id) do nothing`);
});

afterAll(async () => {
  await db.execute(sql`delete from map.parking where id like 't%'`);
});

describe("parkingNear", () => {
  it("lists lots nearest first, tiny lots later, none past the radius", async () => {
    const lots = (await parkingNear([...DEST])).filter((l) =>
      l.id.startsWith("t"),
    );
    expect(lots.map((l) => l.id)).toEqual(["t1", "t2", "t3"]);
    expect(lots[0]!.distance).toBeCloseTo(114, -1);
    expect(lots[0]).toMatchObject({
      fee: "yes",
      capacity: 800,
      customersOnly: false,
    });
  });
});
