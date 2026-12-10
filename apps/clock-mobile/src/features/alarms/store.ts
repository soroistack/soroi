import type { Alarm } from "~/features/alarms/alarm";
import { useSyncExternalStore } from "react";
import Storage from "expo-sqlite/kv-store";
import { sortAlarms } from "~/features/alarms/alarm";
import {
  cancelAlarm,
  scheduleAlarm,
  scheduledIds,
} from "~/features/alarms/native";

// The list the app shows. The native module keeps its own copy of the enabled alarms, so they
// ring and repeat without the app. Every change here goes to the native side too.
const KEY = "alarms";
const listeners = new Set<() => void>();

function read(): Alarm[] {
  try {
    const saved = JSON.parse(Storage.getItemSync(KEY) ?? "[]") as Alarm[];
    return Array.isArray(saved) ? sortAlarms(saved) : [];
  } catch {
    return [];
  }
}

let alarms = read();

function write(next: Alarm[]) {
  alarms = sortAlarms(next);
  Storage.setItemSync(KEY, JSON.stringify(alarms));
  for (const listener of listeners) listener();
}

export function useAlarms(): Alarm[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => alarms,
  );
}

export function getAlarm(id: string) {
  return alarms.find((alarm) => alarm.id === id);
}

export async function saveAlarm(alarm: Alarm) {
  write([...alarms.filter((a) => a.id !== alarm.id), alarm]);
  if (alarm.enabled) await scheduleAlarm(alarm);
  else await cancelAlarm(alarm.id);
}

export async function setEnabled(id: string, enabled: boolean) {
  const alarm = getAlarm(id);
  if (alarm) await saveAlarm({ ...alarm, enabled });
}

export async function deleteAlarm(id: string) {
  write(alarms.filter((a) => a.id !== id));
  await cancelAlarm(id);
}

/**
 * Runs when the app comes to the front. A one-time alarm that rang is gone on the native side,
 * so it turns off here too. An enabled alarm the native side lost (a reinstall) is set again.
 */
export async function reconcileAlarms() {
  const ids = await scheduledIds();
  if (!ids) return;
  const live = new Set(ids.map((id) => id.toLowerCase()));
  const next: Alarm[] = [];
  let changed = false;
  for (const alarm of alarms) {
    if (alarm.enabled && !live.has(alarm.id.toLowerCase())) {
      if (alarm.days.length === 0) {
        next.push({ ...alarm, enabled: false });
        changed = true;
        continue;
      }
      await scheduleAlarm(alarm);
    }
    next.push(alarm);
  }
  if (changed) write(next);
}
