import type { Connection } from "~/features/backup/network";

export type { Connection } from "~/features/backup/network";

// The browser test build asks the test server (camera-roll.web.ts) which connection it plays.
const ROLL = process.env.EXPO_PUBLIC_TEST_ROLL ?? "";

export async function connection(): Promise<Connection> {
  const res = await fetch(`${ROLL}/network`);
  return ((await res.json()) as { connection: Connection }).connection;
}

export function onConnectionChange(listener: (now: Connection) => void) {
  let last: Connection | null = null;
  const timer = setInterval(async () => {
    const now = await connection();
    if (last && now !== last) listener(now);
    last = now;
  }, 1000);
  return () => clearInterval(timer);
}
