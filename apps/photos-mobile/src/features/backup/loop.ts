import { AppState } from "react-native";
import { onRollChange } from "~/features/backup/camera-roll";
import {
  backupStatus,
  nextRetry,
  retryNow,
  runBackup,
  stopBackup,
} from "~/features/backup/engine";
import { onConnectionChange } from "~/features/backup/network";
import { networkAllows } from "~/features/backup/plan";
import { changeSettings, loadSettings } from "~/features/backup/settings";

const DAY = 24 * 60 * 60_000;
const REGULAR = 5 * 60_000;
const SOON = 30_000;

let timer: ReturnType<typeof setTimeout> | undefined;
let open = false;

function runIn(delay: number) {
  clearTimeout(timer);
  if (open) timer = setTimeout(() => void run(), delay);
}

// The next pass comes in 5 minutes, or sooner after a failure.
async function run(manual = false) {
  await runBackup({ until: Date.now() + DAY, manual });
  const retry = nextRetry();
  if (retry) runIn(Math.min(REGULAR, Math.max(SOON, retry - Date.now())));
  else runIn(backupStatus().phase === "error" ? SOON : REGULAR);
}

/**
 * Backs up while the app is open: at start, when it comes back to the front, a few seconds after
 * the camera roll changes, when the connection changes and every 5 minutes. Returns the stop.
 */
export function startBackupLoop() {
  open = true;
  void run();
  const appState = AppState.addEventListener("change", (state) => {
    if (state === "active") void run();
  });
  const stopRoll = onRollChange(() => runIn(3000));
  const stopNetwork = onConnectionChange((now) => {
    // An upload that began on Wi-Fi must not go on over mobile data.
    if (!networkAllows(now, loadSettings().wifiOnly))
      void stopBackup().then(() => run());
    else {
      retryNow();
      runIn(1000);
    }
  });
  return () => {
    open = false;
    clearTimeout(timer);
    appState.remove();
    stopRoll();
    stopNetwork();
    void stopBackup();
  };
}

/** "Back up now": one pass, also while automatic backup is off. */
export async function backUpNow() {
  retryNow();
  await stopBackup();
  await run(true);
}

/** Saves the choice and lets the backup follow it at once. */
export async function chooseBackup(choice: {
  auto?: boolean;
  wifiOnly?: boolean;
}) {
  changeSettings({ ...choice, asked: true });
  await stopBackup();
  await run();
}
