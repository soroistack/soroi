import type { Timetable } from "~/features/transit/server/timetable";
import { addDays } from "~/features/transit/server/timetable";

export type Lane = {
  pattern: number;
  trips: Int32Array;
  shifts: Int32Array;
};

export type ServiceDay = {
  lanes: Lane[];
  lanesAtStop: Map<number, { lane: number; index: number }[]>;
};

const DAY = 86_400;
const EVENING_BEFORE = -6 * 3600;
const MORNING_AFTER = 36 * 3600;

type Run = { trip: number; shift: number; from: number };

export function serviceDay(timetable: Timetable, date: string): ServiceDay {
  const { patterns, tripService, tripTimesAt, times, serviceDates } = timetable;
  const calendar = [-1, 0, 1].map((offset) => ({
    shift: offset * DAY,
    date: addDays(date, offset),
  }));
  const lanes: Lane[] = [];
  const lanesAtStop: ServiceDay["lanesAtStop"] = new Map();

  patterns.forEach((pattern, patternIndex) => {
    const length = pattern.stops.length;
    const runs: Run[] = [];
    for (const { shift, date: day } of calendar)
      for (const trip of pattern.trips) {
        if (!serviceDates[tripService[trip]!]!.has(day)) continue;
        const from = times[tripTimesAt[trip]! + 1]! + shift;
        const to = times[tripTimesAt[trip]! + 2 * length - 2]! + shift;
        if (to >= EVENING_BEFORE && from <= MORNING_AFTER)
          runs.push({ trip, shift, from });
      }
    runs.sort((a, b) => a.from - b.from);

    const overtakes = (earlier: Run, later: Run) => {
      for (let i = 0; i < 2 * length; i++)
        if (
          times[tripTimesAt[later.trip]! + i]! + later.shift <
          times[tripTimesAt[earlier.trip]! + i]! + earlier.shift
        )
          return true;
      return false;
    };
    const groups: Run[][] = [];
    for (const run of runs) {
      const group = groups.find((g) => !overtakes(g.at(-1)!, run));
      if (group) group.push(run);
      else groups.push([run]);
    }
    for (const group of groups) {
      pattern.stops.forEach((stop, index) => {
        const at = lanesAtStop.get(stop) ?? [];
        at.push({ lane: lanes.length, index });
        lanesAtStop.set(stop, at);
      });
      lanes.push({
        pattern: patternIndex,
        trips: Int32Array.from(group, (run) => run.trip),
        shifts: Int32Array.from(group, (run) => run.shift),
      });
    }
  });
  return { lanes, lanesAtStop };
}
