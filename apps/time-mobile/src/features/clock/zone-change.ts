import { reloadAppAsync } from "expo";
import { AppState } from "react-native";
import { phoneTimeZone } from "~/features/clock/clock";

const zoneAtStart = phoneTimeZone();

/**
 * Hermes keeps the time zone it had at launch, so after a flight an open app would show the old
 * clock times. The app restarts when it comes back to the front in another zone. Everything is in SQLite.
 */
export function watchZone() {
  const subscription = AppState.addEventListener("change", (state) => {
    if (state === "active" && phoneTimeZone() !== zoneAtStart) {
      void reloadAppAsync("The time zone changed");
    }
  });
  return () => subscription.remove();
}
