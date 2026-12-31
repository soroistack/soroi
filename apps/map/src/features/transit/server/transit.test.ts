import type { LngLat } from "@soroi/map-nav";
import type { Walk } from "~/features/transit/server/plan-transit";
import { distance } from "@soroi/map-nav";
import { describe, expect, it } from "vitest";
import { planTransit } from "~/features/transit/server/plan-transit";
import { readTimetable } from "~/features/transit/server/timetable";

const FILES: Record<string, string> = {
  "calendar.txt": `service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date
work,1,1,1,1,1,0,0,20261201,20270131`,
  "calendar_dates.txt": `service_id,date,exception_type
work,20270101,2`,
  "stops.txt": `stop_id,stop_name,stop_lat,stop_lon
kopli,Kopli,59.46,24.66
balti,"Balti jaam, ees",59.44,24.735
balti2,Balti jaam,59.4405,24.736
nomme,Nõmme,59.386,24.686`,
  "routes.txt": `route_id,route_short_name,route_long_name,route_type
t1,T1,Kopli - Kadriorg,0
b5,5,Balti jaam - Nõmme,3
b9,9,Kopli - Nõmme,3`,
  "trips.txt": `route_id,service_id,trip_id,trip_headsign,shape_id
t1,work,t1a,Kadriorg,
t1,work,t1b,Kadriorg,
b5,work,b5a,Nõmme,
b5,work,b5b,Nõmme,
b5,work,b5night,Nõmme,
b9,work,b9a,Nõmme,`,
  "stop_times.txt": `trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type
t1a,08:00:00,08:00:00,kopli,1,0,0
t1a,08:10:00,08:10:00,balti,2,0,0
t1b,08:20:00,08:20:00,kopli,1,0,0
t1b,08:30:00,08:30:00,balti,2,0,0
b5a,08:14:00,08:14:00,balti2,1,0,0
b5a,08:30:00,08:30:00,nomme,2,0,0
b5b,08:40:00,08:40:00,balti2,1,0,0
b5b,08:56:00,08:56:00,nomme,2,0,0
b5night,24:30:00,24:30:00,balti2,1,0,0
b5night,24:46:00,24:46:00,nomme,2,0,0
b9a,08:05:00,08:05:00,kopli,1,0,0
b9a,09:10:00,09:10:00,nomme,2,0,0`,
};

const KOPLI: LngLat = [24.661, 59.4601];
const BALTI: LngLat = [24.7362, 59.4406];
const NOMME: LngLat = [24.6862, 59.3865];

const walk = async (from: LngLat, to: LngLat): Promise<Walk> => {
  const metres = distance(from, to);
  return { metres, seconds: metres, line: [from, to] };
};

async function plan(from: LngLat, to: LngLat, times: object) {
  const timetable = await readTimetable(async function* (name) {
    yield (FILES[name] ?? "").split("\n");
  }, "2026-12-30");
  const now = Date.parse("2026-12-30T06:00:00+02:00");
  return planTransit(timetable, { from, to, ...times }, walk, now);
}

const rides = (trips: Awaited<ReturnType<typeof plan>>) =>
  trips.map((trip) =>
    trip.legs.flatMap((leg) => (leg.kind === "ride" ? [leg.name] : [])),
  );

describe("planTransit", () => {
  it("changes from the tram to the bus and walks between the stops", async () => {
    const trips = await plan(KOPLI, NOMME, {
      departAt: "2026-12-30T07:55:00+02:00",
    });
    expect(rides(trips)).toEqual([["T1", "5"], ["9"], ["T1", "5"]]);
    expect(trips[0]!.legs.map((leg) => leg.kind)).toEqual([
      "walk",
      "ride",
      "walk",
      "ride",
      "walk",
    ]);
    expect(trips[0]!.legs[1]).toMatchObject({
      vehicle: "tram",
      from: "Kopli",
      to: "Balti jaam, ees",
      departure: Date.parse("2026-12-30T08:00:00+02:00"),
      arrival: Date.parse("2026-12-30T08:10:00+02:00"),
    });
  });

  it("arrives in time", async () => {
    const trips = await plan(KOPLI, NOMME, {
      arriveBy: "2026-12-30T08:45:00+02:00",
    });
    expect(rides(trips)).toEqual([["T1", "5"]]);
    expect(trips[0]!.arrival).toBeLessThan(
      Date.parse("2026-12-30T08:45:00+02:00"),
    );
  });

  it("finds the night bus of the day before", async () => {
    const trips = await plan(BALTI, NOMME, {
      departAt: "2026-12-31T00:20:00+02:00",
    });
    expect(trips[0]!.legs.find((leg) => leg.kind === "ride")!.departure).toBe(
      Date.parse("2026-12-31T00:30:00+02:00"),
    );
  });

  it("does not run weekday lines on a holiday", async () => {
    await expect(
      plan(KOPLI, NOMME, { departAt: "2027-01-01T07:55:00+02:00" }),
    ).rejects.toThrow("No public transport");
  });
});
