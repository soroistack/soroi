import type { Alarm } from "~/features/alarms/alarm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  deleteAlarm,
  getAlarm,
  reconcileAlarms,
  saveAlarm,
  setEnabled,
} from "~/features/alarms/store";

// The native side: the ids it will ring, and a switch that makes it refuse.
const phone = vi.hoisted(() => ({
  set: new Set<string>(),
  refuse: (id: string): boolean => id === "",
}));

vi.mock("expo-sqlite/kv-store", () => ({
  default: { getItemSync: () => null, setItemSync: () => {} },
}));
vi.mock("~/features/alarms/native", () => ({
  scheduleAlarm: async ({ id }: Alarm) => {
    // Like AlarmKit: the old alarm is cancelled before the new one is accepted.
    phone.set.delete(id);
    await Promise.resolve();
    if (phone.refuse(id)) throw new Error("Alarms are off");
    phone.set.add(id);
  },
  cancelAlarm: async (id: string) => void phone.set.delete(id),
  scheduledIds: async () => [...phone.set],
}));

const alarm = (id: string, days: Alarm["days"] = []): Alarm => ({
  id,
  hour: 7,
  minute: 0,
  days,
  label: "",
  sound: "default",
  snoozeMinutes: 9,
  enabled: true,
});

const ids = ["once", "daily", "second", "new"];

beforeEach(async () => {
  phone.refuse = () => false;
  for (const id of ids) await deleteAlarm(id);
});

describe("the alarm list", () => {
  it("does not show an alarm as on when the phone refused it", async () => {
    await saveAlarm(alarm("once"));
    phone.refuse = () => true;
    await expect(saveAlarm(alarm("new"))).rejects.toThrow("Alarms are off");
    expect(getAlarm("new")).toBeUndefined();
    await expect(saveAlarm({ ...alarm("once"), hour: 8 })).rejects.toThrow(
      "Alarms are off",
    );
    expect(getAlarm("once")).toMatchObject({ hour: 7, enabled: false });
  });

  it("keeps an alarm on that is saved while the app comes to the front", async () => {
    // The permission question closes, the app is active again and the save goes on.
    await Promise.all([saveAlarm(alarm("new")), reconcileAlarms()]);
    expect(phone.set.has("new")).toBe(true);
    expect(getAlarm("new")?.enabled).toBe(true);
  });

  it("turns off a one-time alarm that rang", async () => {
    await saveAlarm(alarm("once"));
    phone.set.delete("once");
    await reconcileAlarms();
    expect(getAlarm("once")?.enabled).toBe(false);
  });

  it("sets every lost repeating alarm again, also after one the phone refuses", async () => {
    await saveAlarm(alarm("daily", [1, 2, 3]));
    await saveAlarm(alarm("second", [1, 2, 3]));
    phone.set.clear();
    phone.refuse = (id) => id === "daily";
    await reconcileAlarms();
    expect([...phone.set]).toEqual(["second"]);
  });

  it("turns an alarm off and on", async () => {
    await saveAlarm(alarm("daily", [1]));
    await setEnabled("daily", false);
    expect(phone.set.has("daily")).toBe(false);
    await setEnabled("daily", true);
    expect(phone.set.has("daily")).toBe(true);
  });
});
