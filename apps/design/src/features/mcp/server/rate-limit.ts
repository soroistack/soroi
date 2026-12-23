// In-memory limits per person, so a looping agent cannot flood the server with pushes.
// One server process only, like the live bus.
const WINDOW_MS = 10 * 60 * 1000;

export const LIMITS = {
  write: 12,
  read: 60,
} as const;

const calls = new Map<string, number[]>();

// Returns the seconds to wait, or 0 when the call may go ahead (and counts it).
export function waitSeconds(
  userId: string,
  kind: keyof typeof LIMITS,
  now = Date.now(),
) {
  const key = `${kind}:${userId}`;
  const recent = (calls.get(key) ?? []).filter(
    (time) => now - time < WINDOW_MS,
  );
  if (recent.length >= LIMITS[kind]) {
    calls.set(key, recent);
    return Math.ceil((recent[0]! + WINDOW_MS - now) / 1000);
  }
  recent.push(now);
  calls.set(key, recent);
  return 0;
}

export function resetLimits() {
  calls.clear();
}
