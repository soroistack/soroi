import type { LngLat } from "@soroi/map-nav";
import type { ReadLines } from "~/features/transit/server/gtfs-zip";
import type { Vehicle } from "~/features/transit/trip";
import { distance } from "@soroi/map-nav";

export type Pattern = {
  route: number;
  stops: Uint32Array;
  canBoard: Uint8Array;
  canAlight: Uint8Array;
  trips: number[];
};

export type StopWalk = { stop: number; seconds: number };

export type Timetable = {
  stopNames: string[];
  stopPositions: LngLat[];
  routes: { name: string; vehicle: Vehicle }[];
  patterns: Pattern[];
  tripService: number[];
  tripHeadsign: string[];
  tripShape: (Float32Array | null)[];
  tripTimesAt: number[];
  times: Int32Array;
  serviceDates: Set<string>[];
  stopGrid: Map<string, number[]>;
  transfers: StopWalk[][];
};

export const DAYS_AHEAD = 14;
const CELL_LNG = 0.02;
const CELL_LAT = 0.01;
const TRANSFER_METRES = 350;
const WALK_METRES_PER_SECOND = 1.25;
const STREETS_LONGER_THAN_AIR = 1.35;
const NOT_ALLOWED = "1";
const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

export function walkSeconds(metres: number) {
  return Math.round(
    (metres * STREETS_LONGER_THAN_AIR) / WALK_METRES_PER_SECOND,
  );
}

export function addDays(date: string, days: number) {
  const at = new Date(`${date}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

function splitCsv(line: string): string[] {
  if (!line.includes('"')) return line.split(",");
  return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(
    (m) => m[1]?.replaceAll('""', '"') ?? m[2] ?? "",
  );
}

async function* rows<Column extends string>(
  read: ReadLines,
  file: string,
  columns: readonly Column[],
): AsyncGenerator<Record<Column, string>> {
  let at: number[] | null = null;
  for await (const lines of read(file)) {
    for (const line of lines) {
      const cells = splitCsv(line.trimEnd());
      if (cells.length < 2) continue;
      if (!at) {
        at = columns.map((column) => cells.indexOf(column));
        continue;
      }
      const row = {} as Record<Column, string>;
      for (let i = 0; i < columns.length; i++)
        row[columns[i]!] = cells[at[i]!] ?? "";
      yield row;
    }
  }
}

function isoDate(compact: string) {
  return `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`;
}

function secondsOf(clock: string) {
  if (!clock) return -1;
  const [h, m, s] = clock.split(":");
  return Number(h) * 3600 + Number(m) * 60 + Number(s ?? 0);
}

function vehicleOf(type: number): Vehicle | null {
  if (type >= 1100 && type < 1200) return null;
  if (type === 0 || (type >= 900 && type < 1000)) return "tram";
  if (type === 1 || type === 2 || (type >= 100 && type < 200)) return "train";
  if (type === 4 || (type >= 1000 && type < 1100)) return "ferry";
  return "bus";
}

async function readServices(read: ReadLines, today: string) {
  const dates = Array.from({ length: DAYS_AHEAD + 3 }, (_, i) =>
    addDays(today, i - 1),
  );
  const services = new Map<string, Set<string>>();
  for await (const row of rows(read, "calendar.txt", [
    "service_id",
    "start_date",
    "end_date",
    ...WEEKDAYS,
  ])) {
    const from = isoDate(row.start_date);
    const to = isoDate(row.end_date);
    services.set(
      row.service_id,
      new Set(
        dates.filter(
          (date) =>
            date >= from &&
            date <= to &&
            row[WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]!] === "1",
        ),
      ),
    );
  }
  for await (const row of rows(read, "calendar_dates.txt", [
    "service_id",
    "date",
    "exception_type",
  ])) {
    const date = isoDate(row.date);
    if (!dates.includes(date)) continue;
    const service = services.get(row.service_id) ?? new Set();
    if (row.exception_type === "1") service.add(date);
    else service.delete(date);
    services.set(row.service_id, service);
  }
  return services;
}

function growingTable<Cells extends Int32Array | Float32Array>(
  make: (length: number) => Cells,
) {
  let cells = make(1 << 20);
  let used = 0;
  return {
    add: (row: number[]) => {
      if (used + row.length > cells.length) {
        const larger = make(cells.length * 2);
        larger.set(cells);
        cells = larger;
      }
      cells.set(row, used);
      used += row.length;
      return used - row.length;
    },
    row: (at: number, width: number) => cells.subarray(at, at + width),
    cells: () => cells.slice(0, used) as Cells,
  };
}

type Visit = {
  order: number;
  stop: number;
  arrival: number;
  departure: number;
  canBoard: number;
  canAlight: number;
};

function fillMissingTimes(visits: Visit[]) {
  let known = 0;
  for (let i = 1; i < visits.length; i++) {
    if (visits[i]!.arrival < 0) continue;
    const from = visits[known]!.departure;
    const step = (visits[i]!.arrival - from) / (i - known);
    for (let k = known + 1; k < i; k++)
      visits[k]!.arrival = visits[k]!.departure = Math.round(
        from + step * (k - known),
      );
    known = i;
  }
}

function cellOf([lng, lat]: LngLat) {
  return [Math.floor(lng / CELL_LNG), Math.floor(lat / CELL_LAT)] as const;
}

export function stopsNear(
  timetable: Pick<Timetable, "stopGrid" | "stopPositions">,
  position: LngLat,
  metres: number,
) {
  const [x, y] = cellOf(position);
  const reach = Math.ceil(metres / 1000);
  const near: { stop: number; metres: number }[] = [];
  for (let dx = -reach; dx <= reach; dx++)
    for (let dy = -reach; dy <= reach; dy++)
      for (const stop of timetable.stopGrid.get(`${x + dx}:${y + dy}`) ?? []) {
        const away = distance(position, timetable.stopPositions[stop]!);
        if (away <= metres) near.push({ stop, metres: away });
      }
  return near.sort((a, b) => a.metres - b.metres);
}

async function readStops(read: ReadLines) {
  const index = new Map<string, number>();
  const names: string[] = [];
  const positions: LngLat[] = [];
  for await (const row of rows(read, "stops.txt", [
    "stop_id",
    "stop_name",
    "stop_lat",
    "stop_lon",
  ])) {
    index.set(row.stop_id, names.length);
    names.push(row.stop_name);
    positions.push([Number(row.stop_lon), Number(row.stop_lat)]);
  }
  return { index, names, positions };
}

async function readRoutes(read: ReadLines) {
  const index = new Map<string, number>();
  const routes: Timetable["routes"] = [];
  for await (const row of rows(read, "routes.txt", [
    "route_id",
    "route_short_name",
    "route_long_name",
    "route_type",
  ])) {
    const vehicle = vehicleOf(Number(row.route_type));
    if (!vehicle) continue;
    index.set(row.route_id, routes.length);
    routes.push({
      name: row.route_short_name || row.route_long_name,
      vehicle,
    });
  }
  return { index, routes };
}

async function readShapes(read: ReadLines, wanted: Set<string>) {
  const points = growingTable((length) => new Float32Array(length));
  const pointsOf = new Map<string, number[]>();
  for await (const row of rows(read, "shapes.txt", [
    "shape_id",
    "shape_pt_lat",
    "shape_pt_lon",
    "shape_pt_sequence",
  ])) {
    if (!wanted.has(row.shape_id)) continue;
    const shape = pointsOf.get(row.shape_id) ?? [];
    pointsOf.set(row.shape_id, shape);
    shape.push(
      points.add([
        Number(row.shape_pt_sequence),
        Number(row.shape_pt_lon),
        Number(row.shape_pt_lat),
      ]),
    );
  }
  const shapes = new Map<string, Float32Array>();
  for (const [id, shape] of pointsOf)
    shapes.set(
      id,
      Float32Array.from(
        shape
          .map((at) => points.row(at, 3))
          .sort((a, b) => a[0]! - b[0]!)
          .flatMap(([, lng, lat]) => [lng!, lat!]),
      ),
    );
  return shapes;
}

export async function readTimetable(
  read: ReadLines,
  today: string,
): Promise<Timetable> {
  const serviceIndex = new Map<string, number>();
  const serviceDates: Set<string>[] = [];
  for (const [id, dates] of await readServices(read, today)) {
    if (!dates.size) continue;
    serviceIndex.set(id, serviceDates.length);
    serviceDates.push(dates);
  }
  const stops = await readStops(read);
  const { index: routeIndex, routes } = await readRoutes(read);

  const planned = new Map<
    string,
    { route: number; service: number; headsign: string; shape: string }
  >();
  for await (const row of rows(read, "trips.txt", [
    "trip_id",
    "route_id",
    "service_id",
    "trip_headsign",
    "shape_id",
  ])) {
    const service = serviceIndex.get(row.service_id);
    const route = routeIndex.get(row.route_id);
    if (service === undefined || route === undefined) continue;
    planned.set(row.trip_id, {
      route,
      service,
      headsign: row.trip_headsign,
      shape: row.shape_id,
    });
  }
  const shapes = await readShapes(
    read,
    new Set([...planned.values()].map((trip) => trip.shape)),
  );

  const patterns: Pattern[] = [];
  const patternIndex = new Map<string, number>();
  const tripService: number[] = [];
  const tripHeadsign: string[] = [];
  const tripShape: Timetable["tripShape"] = [];
  const tripTimesAt: number[] = [];
  const times = growingTable((length) => new Int32Array(length));

  const addTrip = (id: string, visits: Visit[]) => {
    const trip = planned.get(id)!;
    if (visits.length < 2) return;
    visits.sort((a, b) => a.order - b.order);
    fillMissingTimes(visits);
    const key = [
      trip.route,
      ...visits.map((v) => `${v.stop}${v.canBoard}${v.canAlight}`),
    ].join();
    let pattern = patternIndex.get(key);
    if (pattern === undefined) {
      pattern = patterns.length;
      patternIndex.set(key, pattern);
      patterns.push({
        route: trip.route,
        stops: Uint32Array.from(visits, (v) => v.stop),
        canBoard: Uint8Array.from(visits, (v) => v.canBoard),
        canAlight: Uint8Array.from(visits, (v) => v.canAlight),
        trips: [],
      });
    }
    patterns[pattern]!.trips.push(tripService.length);
    tripService.push(trip.service);
    tripHeadsign.push(trip.headsign);
    tripShape.push(shapes.get(trip.shape) ?? null);
    tripTimesAt.push(
      times.add(visits.flatMap((visit) => [visit.arrival, visit.departure])),
    );
  };

  const visits = growingTable((length) => new Int32Array(length));
  const visitsOf = new Map<string, number[]>();
  for await (const row of rows(read, "stop_times.txt", [
    "trip_id",
    "arrival_time",
    "departure_time",
    "stop_id",
    "stop_sequence",
    "pickup_type",
    "drop_off_type",
  ])) {
    const stop = stops.index.get(row.stop_id);
    if (stop === undefined || !planned.has(row.trip_id)) continue;
    const trip = visitsOf.get(row.trip_id) ?? [];
    visitsOf.set(row.trip_id, trip);
    trip.push(
      visits.add([
        Number(row.stop_sequence),
        stop,
        secondsOf(row.arrival_time || row.departure_time),
        secondsOf(row.departure_time || row.arrival_time),
        Number(row.pickup_type !== NOT_ALLOWED),
        Number(row.drop_off_type !== NOT_ALLOWED),
      ]),
    );
  }
  for (const [id, trip] of visitsOf)
    addTrip(
      id,
      trip.map((at) => {
        const cells = visits.row(at, 6);
        return {
          order: cells[0]!,
          stop: cells[1]!,
          arrival: cells[2]!,
          departure: cells[3]!,
          canBoard: cells[4]!,
          canAlight: cells[5]!,
        };
      }),
    );

  const served = new Set<number>();
  for (const pattern of patterns)
    for (const stop of pattern.stops) served.add(stop);
  const stopGrid = new Map<string, number[]>();
  for (const stop of served) {
    const key = cellOf(stops.positions[stop]!).join(":");
    stopGrid.set(key, [...(stopGrid.get(key) ?? []), stop]);
  }
  const grid = { stopGrid, stopPositions: stops.positions };
  const transfers = stops.positions.map((position, stop) =>
    served.has(stop)
      ? stopsNear(grid, position, TRANSFER_METRES)
          .filter((near) => near.stop !== stop)
          .map(({ stop: to, metres }) => ({
            stop: to,
            seconds: walkSeconds(metres),
          }))
      : [],
  );

  return {
    ...grid,
    stopNames: stops.names,
    routes,
    patterns,
    tripService,
    tripHeadsign,
    tripShape,
    tripTimesAt,
    times: times.cells(),
    serviceDates,
    transfers,
  };
}
