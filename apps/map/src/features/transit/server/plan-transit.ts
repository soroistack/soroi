import type { LngLat } from "@soroi/map-nav";
import type { Journey, Ride } from "~/features/transit/server/raptor";
import type { ServiceDay } from "~/features/transit/server/service-day";
import type { Timetable } from "~/features/transit/server/timetable";
import type { RideLeg, TransitTrip, WalkLeg } from "~/features/transit/trip";
import { distance, projectOnSegment } from "@soroi/map-nav";
import { createSearch } from "~/features/transit/server/raptor";
import { serviceDay } from "~/features/transit/server/service-day";
import {
  addDays,
  DAYS_AHEAD,
  stopsNear,
  walkSeconds,
} from "~/features/transit/server/timetable";

export type TransitQuery = {
  from: LngLat;
  to: LngLat;
  departAt?: string;
  arriveBy?: string;
};

export type Walk = { metres: number; seconds: number; line: LngLat[] };
export type PlanWalk = (from: LngLat, to: LngLat) => Promise<Walk>;

export class NoTrip extends Error {}

const HOUR = 3600;
const DEPARTURE_WINDOWS = [HOUR, 3 * HOUR, 12 * HOUR, 24 * HOUR];
const ENOUGH_TRIPS = 3;
const ARRIVE_BY_SEARCH = 12 * HOUR;
const MAX_TRIPS = 5;
const WALK_TO_STOP_METRES = [1000, 3000];
const MAX_STOPS_NEAR = 60;
const CHANGE_COSTS = 5 * 60;
const LATE_START_ALLOWED = 60;
const SAME_PLACE_METRES = 20;
const WALKABLE_METRES = 5000;

const clock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Tallinn",
  dateStyle: "short",
  timeStyle: "medium",
});

export function tallinnTime(ms: number) {
  const [date, time] = clock.format(ms).split(" ") as [string, string];
  const [h, m, s] = time.split(":").map(Number) as [number, number, number];
  return { date, seconds: h * HOUR + m * 60 + s };
}

let cached: { timetable: Timetable; days: Map<string, ServiceDay> } | null =
  null;

function dayOf(timetable: Timetable, date: string) {
  if (cached?.timetable !== timetable) cached = { timetable, days: new Map() };
  const { days } = cached;
  let day = days.get(date);
  if (!day) {
    day = serviceDay(timetable, date);
    if (days.size >= 3) days.delete(days.keys().next().value!);
    days.set(date, day);
  }
  return day;
}

function reachableStops(timetable: Timetable, position: LngLat) {
  for (const metres of WALK_TO_STOP_METRES) {
    const near = stopsNear(timetable, position, metres);
    if (near.length)
      return near.slice(0, MAX_STOPS_NEAR).map((stop) => ({
        stop: stop.stop,
        seconds: walkSeconds(stop.metres),
      }));
  }
  throw new NoTrip("There is no stop within 3 km.");
}

const cost = (journey: Journey) =>
  journey.arrival - journey.departure / 2 + journey.rides.length * CHANGE_COSTS;

function worthTheChanges(journey: Journey, _: number, all: Journey[]) {
  return !all.some((simpler) => {
    const fewerRides = journey.rides.length - simpler.rides.length;
    const leavesEarlier = Math.max(0, journey.departure - simpler.departure);
    const arrivesLater = Math.max(0, simpler.arrival - journey.arrival);
    return (
      fewerRides > 0 && leavesEarlier + arrivesLater < fewerRides * CHANGE_COSTS
    );
  });
}

function findJourneys(
  timetable: Timetable,
  query: TransitQuery,
  date: string,
  seconds: number,
) {
  const day = dayOf(timetable, date);
  const access = reachableStops(timetable, query.from);
  const egress = reachableStops(timetable, query.to);
  if (query.arriveBy) {
    const search = createSearch(timetable, day, access, egress, seconds + 1);
    const found: Journey[] = [];
    for (let back = 0; back < ARRIVE_BY_SEARCH; back += HOUR) {
      const latest = seconds - back;
      for (const leave of search.boardingTimes(latest - HOUR, latest - 1)) {
        found.push(...search.leaveAt(leave));
        if (found.filter(worthTheChanges).length >= MAX_TRIPS)
          return found.filter(worthTheChanges);
      }
    }
    return found.filter(worthTheChanges);
  }
  let found: Journey[] = [];
  for (const window of DEPARTURE_WINDOWS) {
    const search = createSearch(timetable, day, access, egress);
    found = search
      .boardingTimes(seconds, seconds + window)
      .flatMap(search.leaveAt)
      .filter(worthTheChanges);
    if (found.length >= ENOUGH_TRIPS) break;
  }
  return found.sort((a, b) => cost(a) - cost(b)).slice(0, MAX_TRIPS);
}

function passes(line: LngLat[], point: LngLat, from: number) {
  const metres: number[] = [];
  for (let i = from; i < line.length - 1; i++)
    metres.push(projectOnSegment(point, line[i]!, line[i + 1]!).distance);
  const nearest = metres.reduce((a, b) => Math.min(a, b), Infinity);
  const index = from + metres.findIndex((m) => m <= nearest + 15);
  return { index, at: projectOnSegment(point, line[index]!, line[index + 1]!) };
}

function shapeLine(shape: Float32Array): LngLat[] {
  return Array.from({ length: shape.length / 2 }, (_, i) => [
    shape[2 * i]!,
    shape[2 * i + 1]!,
  ]);
}

function rideLine(timetable: Timetable, ride: Ride): LngLat[] {
  const stops = [...timetable.patterns[ride.pattern]!.stops].map(
    (stop) => timetable.stopPositions[stop]!,
  );
  const shape = shapeLine(timetable.tripShape[ride.trip] ?? new Float32Array());
  if (shape.length < 2)
    return stops.slice(ride.boardIndex, ride.alightIndex + 1);
  let board = passes(shape, stops[0]!, 0);
  for (let i = 1; i <= ride.boardIndex; i++)
    board = passes(shape, stops[i]!, board.index);
  let alight = board;
  for (let i = ride.boardIndex + 1; i <= ride.alightIndex; i++)
    alight = passes(shape, stops[i]!, alight.index);
  return [
    board.at.point,
    ...shape.slice(board.index + 1, alight.index + 1),
    alight.at.point,
  ];
}

async function toTrip(
  timetable: Timetable,
  journey: Journey,
  query: TransitQuery,
  midnight: number,
  walk: PlanWalk,
): Promise<TransitTrip> {
  const { patterns, routes, stopNames, stopPositions, times, tripTimesAt } =
    timetable;
  const ms = (seconds: number) => midnight + seconds * 1000;
  const legs: (WalkLeg | RideLeg)[] = [];
  let here = query.from;
  let ready: number | null = null;

  const walkTo = async (to: LngLat, name: string | null, before?: number) => {
    if (distance(here, to) < SAME_PLACE_METRES) return;
    const { metres, seconds, line } = await walk(here, to);
    const departure = ready ?? before! - seconds * 1000;
    ready = departure + seconds * 1000;
    legs.push({
      kind: "walk",
      departure,
      arrival: ready,
      metres,
      to: name,
      line,
    });
  };

  for (const ride of journey.rides) {
    const pattern = patterns[ride.pattern]!;
    const from = pattern.stops[ride.boardIndex]!;
    const to = pattern.stops[ride.alightIndex]!;
    const at = tripTimesAt[ride.trip]!;
    const departure = ms(times[at + 2 * ride.boardIndex + 1]! + ride.shift);
    const arrival = ms(times[at + 2 * ride.alightIndex]! + ride.shift);
    await walkTo(stopPositions[from]!, stopNames[from]!, departure);
    legs.push({
      kind: "ride",
      vehicle: routes[pattern.route]!.vehicle,
      name: routes[pattern.route]!.name,
      headsign:
        timetable.tripHeadsign[ride.trip] || stopNames[pattern.stops.at(-1)!]!,
      from: stopNames[from]!,
      to: stopNames[to]!,
      stops: ride.alightIndex - ride.boardIndex,
      departure,
      arrival,
      line: rideLine(timetable, ride),
    });
    here = stopPositions[to]!;
    ready = arrival;
  }
  await walkTo(query.to, null);
  return {
    departure: legs[0]!.departure,
    arrival: legs.at(-1)!.arrival,
    legs,
  };
}

function makesEveryRide({ legs }: TransitTrip) {
  return legs.every(
    (leg, i) =>
      leg.kind === "walk" || i === 0 || legs[i - 1]!.arrival <= leg.departure,
  );
}

export async function planTransit(
  timetable: Timetable,
  query: TransitQuery,
  walk: PlanWalk,
  now = Date.now(),
): Promise<TransitTrip[]> {
  const at = Date.parse(query.arriveBy ?? query.departAt ?? "") || now;
  const { date, seconds } = tallinnTime(at);
  if (date > addDays(tallinnTime(now).date, DAYS_AHEAD))
    throw new NoTrip("Timetables reach two weeks ahead.");
  const midnight = Math.floor(at / 1000) * 1000 - seconds * 1000;

  const onFootSeconds =
    distance(query.from, query.to) < WALKABLE_METRES
      ? (await walk(query.from, query.to)).seconds
      : Infinity;
  const trips: TransitTrip[] = [];
  for (const journey of findJourneys(timetable, query, date, seconds)) {
    const trip = await toTrip(timetable, journey, query, midnight, walk);
    if (!makesEveryRide(trip)) continue;
    if (trip.arrival - trip.departure >= onFootSeconds * 1000) continue;
    if (
      query.arriveBy
        ? trip.arrival > at
        : trip.departure < at - LATE_START_ALLOWED * 1000
    )
      continue;
    trips.push(trip);
  }
  if (!trips.length)
    throw new NoTrip(
      onFootSeconds < HOUR
        ? "Walking is faster than any bus, tram or train now."
        : "No public transport between these places at this time.",
    );
  return trips.sort((a, b) => a.departure - b.departure);
}
