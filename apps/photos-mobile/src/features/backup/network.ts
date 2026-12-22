import type { NetworkState } from "expo-network";
import { addNetworkStateListener, getNetworkStateAsync } from "expo-network";

/** A cable counts as Wi-Fi. A connection the phone does not name counts as mobile data. */
export type Connection = "none" | "wifi" | "mobile";

function connectionOf({ type, isConnected }: NetworkState): Connection {
  if (isConnected === false || !type || type === "NONE") return "none";
  return type === "WIFI" || type === "ETHERNET" ? "wifi" : "mobile";
}

export async function connection() {
  return connectionOf(await getNetworkStateAsync());
}

/** Calls back with each new connection. Returns the stop. */
export function onConnectionChange(listener: (now: Connection) => void) {
  const subscription = addNetworkStateListener((state) =>
    listener(connectionOf(state)),
  );
  return () => subscription.remove();
}
