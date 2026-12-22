import { useSyncExternalStore } from "react";
import { readJson, writeJson } from "~/features/backup/disk";

export type BackupSettings = {
  /** Backs up new photos and videos by itself: while the app is open and in the background. */
  auto: boolean;
  /** Uploads only on Wi-Fi, so the backup never uses mobile data. */
  wifiOnly: boolean;
};

const FILE = "backup-settings.json";
const DEFAULTS: BackupSettings = { auto: false, wifiOnly: true };

let settings: BackupSettings | null = null;
const listeners = new Set<() => void>();

export function loadSettings(): BackupSettings {
  settings ??= { ...DEFAULTS, ...readJson<Partial<BackupSettings>>(FILE, {}) };
  return settings;
}

export function changeSettings(patch: Partial<BackupSettings>) {
  settings = { ...loadSettings(), ...patch };
  writeJson(FILE, settings);
  for (const listener of listeners) listener();
}

export function useBackupSettings() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    loadSettings,
  );
}
