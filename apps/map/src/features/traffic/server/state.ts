import type { Bus } from "~/features/traffic/bus";
import type { FlowSegment, RoadEvent } from "~/features/traffic/road-event";
import type { FlowStore } from "~/features/traffic/server/flow";
import type { TrackFix } from "~/features/traffic/server/matching";
import type { TrackSource, Window } from "~/features/traffic/server/tracks";
import { createFlowStore, currentFlow } from "~/features/traffic/server/flow";
import { matchTrack } from "~/features/traffic/server/matching";
import { BUS, fetchBuses } from "~/features/traffic/server/tallinn-buses";
import {
  loadCameras,
  loadRestrictions,
  loadTallinnWorks,
} from "~/features/traffic/server/tarktee";
import {
  addFix,
  forgetTracksBefore,
  recordWindow,
} from "~/features/traffic/server/tracks";
import { currentTimetable } from "~/features/transit/server/timetable-store";
import { env } from "~/platform/env";

// The live traffic picture of this server process. It is rebuilt from the feeds within about
// 15 minutes after a restart, so nothing is stored.

type EventFeed = "restrictions" | "cameras" | "works";

type Live = {
  flow: FlowStore;
  events: Record<EventFeed, RoadEvent[]>;
  status: Record<EventFeed | "buses", string | null>;
  flowCache: { at: number; segments: FlowSegment[] };
  buses: { at: number; list: Bus[] };
  queue: Window[];
  matching: number;
  started: boolean;
};

// One copy per process. In dev, Vite and Nitro load this module more than once, and hot
// reloads load it again; a module-level copy would poll the feeds once per load.
const holder = globalThis as typeof globalThis & { soroiMapTraffic?: Live };
const live: Live = (holder.soroiMapTraffic ??= {
  flow: createFlowStore(),
  events: { restrictions: [], cameras: [], works: [] },
  status: { restrictions: null, cameras: null, works: null, buses: null },
  flowCache: { at: 0, segments: [] },
  buses: { at: 0, list: [] },
  queue: [],
  matching: 0,
  started: false,
});

// Map matching runs in this process and holds it for a moment, so only a few windows go at once.
const MAX_MATCHING = 3;
const MAX_QUEUE = 400;

function pump() {
  while (live.matching < MAX_MATCHING && live.queue.length) {
    const window = live.queue.shift()!;
    live.matching++;
    matchTrack(window.fixes)
      .then((drive) => drive && recordWindow(live.flow, window, drive))
      .catch(() => undefined)
      .finally(() => {
        live.matching--;
        pump();
      });
  }
}

export function addTrackFix(
  vehicle: string,
  fix: TrackFix,
  source: TrackSource,
) {
  const window = addFix(vehicle, fix, source);
  if (!window) return;
  if (live.queue.length >= MAX_QUEUE) live.queue.shift();
  live.queue.push(window);
  pump();
}

export function roadEvents(): RoadEvent[] {
  startTrafficFeeds();
  return [
    ...live.events.restrictions,
    ...live.events.works,
    ...live.events.cameras,
  ];
}

export function flowSegments(now = Date.now()): FlowSegment[] {
  startTrafficFeeds();
  if (now - live.flowCache.at > 10_000)
    live.flowCache = { at: now, segments: currentFlow(live.flow, now) };
  return live.flowCache.segments;
}

export function currentBuses(now = Date.now()): Bus[] {
  startTrafficFeeds();
  return now - live.buses.at > 60_000 ? [] : live.buses.list;
}

export function feedStatus() {
  return { ...live.status, queue: live.queue.length };
}

async function refresh(name: EventFeed, load: () => Promise<RoadEvent[]>) {
  try {
    live.events[name] = await load();
    live.status[name] = new Date().toISOString();
  } catch (error) {
    console.warn(`Traffic feed ${name} failed`, error);
  }
}

async function pollBuses() {
  try {
    const now = Date.now();
    const buses = await fetchBuses();
    live.buses = { at: now, list: buses };
    for (const bus of buses) {
      if (bus.kind === "tram") continue;
      addTrackFix(bus.id, { position: bus.position, time: now }, BUS);
    }
    forgetTracksBefore(now - 5 * 60_000);
    live.status.buses = new Date(now).toISOString();
  } catch (error) {
    console.warn("Traffic feed buses failed", error);
  }
}

async function refreshTimetable() {
  try {
    await currentTimetable();
  } catch (error) {
    console.warn("Timetable failed", error);
  }
}

/** Starts polling the open feeds. The first traffic request calls it; later calls do nothing. */
export function startTrafficFeeds() {
  if (live.started || env.TRAFFIC_FEEDS === "off") return;
  live.started = true;
  const every = (ms: number, task: () => Promise<void>) => {
    void task();
    setInterval(() => void task(), ms).unref();
  };
  every(5 * 60_000, () => refresh("restrictions", loadRestrictions));
  every(10 * 60_000, () => refresh("works", loadTallinnWorks));
  every(12 * 60 * 60_000, () => refresh("cameras", loadCameras));
  every(10_000, pollBuses);
  every(60 * 60_000, refreshTimetable);
}
