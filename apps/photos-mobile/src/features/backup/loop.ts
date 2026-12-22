import { addListener } from "expo-media-library/legacy";
import { addNetworkStateListener } from "expo-network";
import { AppState } from "react-native";
import { runBackup } from "~/features/backup/engine";

const DAY = 24 * 60 * 60 * 1000;

/**
 * Backs up while the app is open: at start, when it comes back to the front, a few seconds after
 * the camera roll changes, when the network changes and every 5 minutes. Returns the stop.
 */
export function startBackupLoop() {
  const controller = new AbortController();
  const run = () =>
    void runBackup({
      until: Date.now() + DAY,
      signal: controller.signal,
      manual: false,
    });
  let soon: ReturnType<typeof setTimeout> | undefined;
  const later = () => {
    clearTimeout(soon);
    soon = setTimeout(run, 3000);
  };
  run();
  const appState = AppState.addEventListener("change", (state) => {
    if (state === "active") run();
  });
  const library = addListener(later);
  const network = addNetworkStateListener(later);
  const timer = setInterval(run, 5 * 60 * 1000);
  return () => {
    clearTimeout(soon);
    clearInterval(timer);
    appState.remove();
    library.remove();
    network.remove();
    controller.abort();
  };
}

/** "Back up now": one pass, also while automatic backup is off. */
export function backUpNow() {
  return runBackup({
    until: Date.now() + DAY,
    signal: new AbortController().signal,
    manual: true,
  });
}
