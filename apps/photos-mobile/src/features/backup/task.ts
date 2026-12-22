import {
  addExpirationListener,
  BackgroundTaskResult,
  registerTaskAsync,
  unregisterTaskAsync,
} from "expo-background-task";
import { defineTask, isTaskRegisteredAsync } from "expo-task-manager";
import { Platform } from "react-native";
import { runBackup } from "~/features/backup/engine";

// The background backup. Android's WorkManager runs it about every 30 minutes on a network.
// iOS decides itself when, often at night on the charger, and ends it when its time is up.
// Uploads started here go on in the background URL session after that.

const TASK = "soroi-photos-backup";
const BUDGET_MS = 4 * 60 * 1000;

defineTask(TASK, async () => {
  const controller = new AbortController();
  const expiry =
    Platform.OS === "ios"
      ? addExpirationListener(() => controller.abort())
      : null;
  try {
    await runBackup({
      until: Date.now() + BUDGET_MS,
      signal: controller.signal,
      manual: false,
    });
    return BackgroundTaskResult.Success;
  } catch {
    return BackgroundTaskResult.Failed;
  } finally {
    expiry?.remove();
  }
});

/** Registers the task while automatic backup is on, and removes it when it is off. */
export async function syncBackgroundTask(auto: boolean) {
  const registered = await isTaskRegisteredAsync(TASK);
  if (auto && !registered)
    await registerTaskAsync(TASK, { minimumInterval: 30 });
  if (!auto && registered) await unregisterTaskAsync(TASK);
}
