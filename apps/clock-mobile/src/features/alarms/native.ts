import type { Alarm } from "~/features/alarms/alarm";
import { requireOptionalNativeModule } from "expo";

export type AlarmPermissions = {
  /** iOS: AlarmKit access. Android has no such switch and always says granted. */
  alarms: "granted" | "denied" | "undetermined";
  notifications: boolean;
  /** Android 14+: the ringing screen may open over the lock screen. */
  fullScreen: boolean;
  /** Android 12+: alarms may ring at the exact minute. */
  exactAlarms: boolean;
};

type NativeAlarm = Omit<Alarm, "enabled">;

type SoroiAlarm = {
  schedule(alarm: NativeAlarm): Promise<void>;
  cancel(id: string): Promise<void>;
  scheduledIds(): Promise<string[]>;
  permissions(): Promise<AlarmPermissions>;
  requestPermissions(): Promise<AlarmPermissions>;
  openSettings(
    kind: "fullScreen" | "exactAlarms" | "notifications" | "app",
  ): void;
  setTheme(theme: Record<string, string>): void;
  previewSound(sound: string): void;
  stopPreview(): void;
};

// Missing in Expo Go: the alarm module needs a development build.
const native = requireOptionalNativeModule<SoroiAlarm>("SoroiAlarm");

export const alarmsAvailable = native !== null;

export function scheduleAlarm(alarm: Alarm) {
  const { id, hour, minute, days, label, sound, snoozeMinutes } = alarm;
  return (
    native?.schedule({ id, hour, minute, days, label, sound, snoozeMinutes }) ??
    Promise.resolve()
  );
}

export function cancelAlarm(id: string) {
  return native?.cancel(id) ?? Promise.resolve();
}

export function scheduledIds() {
  return native?.scheduledIds() ?? Promise.resolve(null);
}

export function alarmPermissions() {
  return native?.permissions() ?? Promise.resolve(null);
}

export function requestAlarmPermissions() {
  return native?.requestPermissions() ?? Promise.resolve(null);
}

export function openAlarmSettings(
  kind: "fullScreen" | "exactAlarms" | "notifications" | "app",
) {
  native?.openSettings(kind);
}

export function setRingTheme(theme: Record<string, string>) {
  native?.setTheme(theme);
}

export function previewSound(sound: string) {
  native?.previewSound(sound);
}

export function stopPreview() {
  native?.stopPreview();
}
