import type { ServiceDay } from "~/features/transit/server/service-day";
import type { StopWalk, Timetable } from "~/features/transit/server/timetable";

export type Ride = {
  pattern: number;
  trip: number;
  shift: number;
  boardIndex: number;
  alightIndex: number;
};

export type Journey = { rides: Ride[]; departure: number; arrival: number };

const MAX_RIDES = 5;
const CHANGE_SECONDS = 60;
const NEVER = 0x7fffffff;

function filled(length: number, value: number) {
  return new Int32Array(length).fill(value);
}

export function createSearch(
  timetable: Timetable,
  day: ServiceDay,
  access: StopWalk[],
  egress: StopWalk[],
  latestArrival = NEVER,
) {
  const { patterns, tripTimesAt, times, transfers, stopNames } = timetable;
  const { lanes, lanesAtStop } = day;
  const stops = stopNames.length;
  const rounds = Array.from({ length: MAX_RIDES + 1 }, () => ({
    arrival: filled(stops, NEVER),
    walkedFrom: filled(stops, -1),
    lane: filled(stops, -1),
    run: filled(stops, -1),
    boardIndex: filled(stops, -1),
    alightIndex: filled(stops, -1),
    destination: latestArrival,
  }));
  const egressSeconds = new Map(egress.map((e) => [e.stop, e.seconds]));

  const departureAt = (lane: number, run: number, index: number) =>
    times[tripTimesAt[lanes[lane]!.trips[run]!]! + 2 * index + 1]! +
    lanes[lane]!.shifts[run]!;
  const arrivalAt = (lane: number, run: number, index: number) =>
    times[tripTimesAt[lanes[lane]!.trips[run]!]! + 2 * index]! +
    lanes[lane]!.shifts[run]!;

  const firstRunAfter = (lane: number, index: number, time: number) => {
    let low = 0;
    let high = lanes[lane]!.trips.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (departureAt(lane, middle, index) < time) low = middle + 1;
      else high = middle;
    }
    return low;
  };

  const improves = (round: number, stop: number, arrival: number) => {
    for (let k = 0; k <= round; k++)
      if (
        arrival >= rounds[k]!.arrival[stop]! ||
        arrival > rounds[k]!.destination
      )
        return false;
    return true;
  };

  const journeyTo = (round: number, stop: number, arrival: number) => {
    const rides: Ride[] = [];
    let at = stop;
    for (let k = round; k > 0; k--) {
      const labels = rounds[k]!;
      const lane = lanes[labels.lane[at]!]!;
      const run = labels.run[at]!;
      const boardIndex = labels.boardIndex[at]!;
      rides.unshift({
        pattern: lane.pattern,
        trip: lane.trips[run]!,
        shift: lane.shifts[run]!,
        boardIndex,
        alightIndex: labels.alightIndex[at]!,
      });
      const boarded = patterns[lane.pattern]!.stops[boardIndex]!;
      const walkedFrom = rounds[k - 1]!.walkedFrom[boarded]!;
      at = walkedFrom >= 0 ? walkedFrom : boarded;
    }
    const first = rides[0]!;
    const firstStop = patterns[first.pattern]!.stops[first.boardIndex]!;
    const walk = access.find((a) => a.stop === firstStop)!.seconds;
    const boards =
      times[tripTimesAt[first.trip]! + 2 * first.boardIndex + 1]! + first.shift;
    return { rides, departure: boards - walk, arrival } satisfies Journey;
  };

  const boardingTimes = (from: number, to: number) => {
    const minutes = new Set<number>();
    for (const { stop, seconds } of access)
      for (const { lane, index } of lanesAtStop.get(stop) ?? []) {
        if (!patterns[lanes[lane]!.pattern]!.canBoard[index]) continue;
        const runs = lanes[lane]!.trips.length;
        for (
          let run = firstRunAfter(lane, index, from + seconds);
          run < runs;
          run++
        ) {
          const leave = departureAt(lane, run, index) - seconds;
          if (leave > to) break;
          minutes.add(Math.max(from, leave - (leave % 60)));
        }
      }
    return [...minutes].sort((a, b) => b - a);
  };

  const leaveAt = (departure: number): Journey[] => {
    const found: Journey[] = [];
    let marked = new Set<number>();
    for (const { stop, seconds } of access) {
      const arrival = departure + seconds;
      if (arrival >= rounds[0]!.arrival[stop]!) continue;
      rounds[0]!.arrival[stop] = arrival;
      marked.add(stop);
    }
    for (let k = 1; k <= MAX_RIDES && marked.size; k++) {
      const before = rounds[k - 1]!;
      const labels = rounds[k]!;
      const change = k > 1 ? CHANGE_SECONDS : 0;
      const boardFrom = new Map<number, number>();
      for (const stop of marked)
        for (const { lane, index } of lanesAtStop.get(stop) ?? [])
          if (index < (boardFrom.get(lane) ?? NEVER))
            boardFrom.set(lane, index);

      const ridden = new Set<number>();
      for (const [lane, start] of boardFrom) {
        const pattern = patterns[lanes[lane]!.pattern]!;
        const runs = lanes[lane]!.trips.length;
        let run = runs;
        let boardIndex = -1;
        for (let index = start; index < pattern.stops.length; index++) {
          const stop = pattern.stops[index]!;
          if (run < runs && pattern.canAlight[index]) {
            const arrival = arrivalAt(lane, run, index);
            if (improves(k, stop, arrival)) {
              labels.arrival[stop] = arrival;
              labels.walkedFrom[stop] = -1;
              labels.lane[stop] = lane;
              labels.run[stop] = run;
              labels.boardIndex[stop] = boardIndex;
              labels.alightIndex[stop] = index;
              ridden.add(stop);
            }
          }
          const ready = before.arrival[stop]!;
          if (ready === NEVER || !pattern.canBoard[index]) continue;
          if (run < runs && departureAt(lane, run, index) < ready + change)
            continue;
          const earlier = firstRunAfter(lane, index, ready + change);
          if (earlier < run) {
            run = earlier;
            boardIndex = index;
          }
        }
      }

      marked = new Set(ridden);
      for (const stop of ridden) {
        const arrival = labels.arrival[stop]!;
        const walk = egressSeconds.get(stop);
        if (walk !== undefined) {
          const there = arrival + walk;
          let best = true;
          for (let round = 0; round <= k; round++)
            if (there >= rounds[round]!.destination) best = false;
          if (best) {
            labels.destination = there;
            const journey = journeyTo(k, stop, there);
            const same = found.findIndex(
              (j) => j.rides.length === journey.rides.length,
            );
            if (same >= 0) found[same] = journey;
            else found.push(journey);
          }
        }
      }
      for (const stop of ridden) {
        if (labels.walkedFrom[stop]! >= 0) continue;
        for (const next of transfers[stop]!) {
          const arrival = labels.arrival[stop]! + next.seconds;
          if (!improves(k, next.stop, arrival)) continue;
          labels.arrival[next.stop] = arrival;
          labels.walkedFrom[next.stop] = stop;
          marked.add(next.stop);
        }
      }
    }
    return found.filter((journey) => journey.departure < departure + 60);
  };

  return { boardingTimes, leaveAt };
}
