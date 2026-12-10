import { useEffect } from "react";
import { AppState } from "react-native";
import { onOpen } from "~/features/tracking/tracker";

// Opening the app is a free chance to send a fresh fix and to restart a watch the system dropped.
const GAP_MS = 2 * 60_000;

export function useOpenFix(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let last = 0;
    const run = () => {
      if (Date.now() - last < GAP_MS) return;
      last = Date.now();
      void onOpen().catch(() => null);
    };
    run();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });
    return () => sub.remove();
  }, [enabled]);
}
