import type { Timetable } from "~/features/transit/server/timetable";
import { zipReader } from "~/features/transit/server/gtfs-zip";
import { tallinnTime } from "~/features/transit/server/plan-transit";
import { readTimetable } from "~/features/transit/server/timetable";
import { env } from "~/platform/env";

type Store = {
  timetable: Timetable | null;
  readOn: string;
  reading: Promise<Timetable> | null;
};

const holder = globalThis as typeof globalThis & { soroiMapTransit?: Store };
const store: Store = (holder.soroiMapTransit ??= {
  timetable: null,
  readOn: "",
  reading: null,
});

async function read(today: string) {
  const response = await fetch(env.MAP_TIMETABLE_URL, {
    headers: { "user-agent": env.MAP_USER_AGENT },
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`Timetable: ${response.status}`);
  const zip = Buffer.from(await response.arrayBuffer());
  store.timetable = await readTimetable(zipReader(zip), today);
  store.readOn = today;
  return store.timetable;
}

export async function currentTimetable(): Promise<Timetable> {
  const today = tallinnTime(Date.now()).date;
  if (store.timetable && store.readOn === today) return store.timetable;
  store.reading ??= read(today).finally(() => (store.reading = null));
  if (!store.timetable) return store.reading;
  store.reading.catch((error: unknown) =>
    console.warn("New timetable failed", error),
  );
  return store.timetable;
}
