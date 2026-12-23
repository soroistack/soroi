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

// One change at a time. Coming back to the app checks the list, and that also happens in the middle
// of a save, when a permission question closes. The check must not turn off a half-saved alarm.
let last: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const turn = last.then(work, work);
  last = turn;
  return turn;
}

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

/** Throws when the phone refuses the alarm. Then a new alarm is not in the list and an old one is off. */
export function saveAlarm(alarm: Alarm) {
  return inTurn(async () => {
    const before = getAlarm(alarm.id);
    const others = alarms.filter((a) => a.id !== alarm.id);
    write([...others, alarm]);
    if (!alarm.enabled) return cancelAlarm(alarm.id);
    try {
      await scheduleAlarm(alarm);
    } catch (error) {
      write(before ? [...others, { ...before, enabled: false }] : others);
      throw error;
    }
  });
}

export async function setEnabled(id: string, enabled: boolean) {
  const alarm = getAlarm(id);
  if (alarm) await saveAlarm({ ...alarm, enabled });
}

export function deleteAlarm(id: string) {
  return inTurn(async () => {
    write(alarms.filter((a) => a.id !== id));
    await cancelAlarm(id);
  });
}

/**
 * Runs when the app comes to the front. A one-time alarm that rang is gone on the native side,
 * so it turns off here too. An enabled alarm the native side lost (a reinstall) is set again.
 */
export function reconcileAlarms() {
  return inTurn(async () => {
    // No answer (iOS can fail to list alarms) says nothing about what rang.
    const ids = await scheduledIds().catch(() => null);
    if (!ids) return;
    const live = new Set(ids.map((id) => id.toLowerCase()));
    const lost = alarms.filter(
      (a) => a.enabled && !live.has(a.id.toLowerCase()),
    );
    if (lost.some((a) => a.days.length === 0))
      write(
        alarms.map((a) =>
          lost.includes(a) && a.days.length === 0
            ? { ...a, enabled: false }
            : a,
        ),
      );
    // A refused alarm stays on in the list, so the next check tries again. The list shows why it cannot ring.
    for (const alarm of lost)
      if (alarm.days.length > 0) await scheduleAlarm(alarm).catch(() => null);
  });
}
