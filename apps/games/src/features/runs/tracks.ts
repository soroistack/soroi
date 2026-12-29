// The rules of the game whose times the leaderboards show: RULES in its physics (crates/sim). A new
// referee/tenths.wasm needs the same number here.
export const RULES = 5;

export const tracks = [
  { id: "low-tide", name: "Low Tide" },
  { id: "switchback", name: "Switchback" },
  { id: "gull-hops", name: "Gull Hops" },
  { id: "the-bowl", name: "The Bowl" },
  { id: "full-circle", name: "Full Circle" },
  { id: "first-snow", name: "First Snow" },
  { id: "red-mile", name: "Red Mile" },
  { id: "night-shift", name: "Night Shift" },
  { id: "whale-road", name: "Whale Road" },
  { id: "thin-ice", name: "Thin Ice" },
  { id: "last-ferry", name: "Last Ferry" },
  { id: "caldera", name: "Caldera" },
];

export type Board = {
  total: number;
  top: { place: number; name: string; timeMs: number; you: boolean }[];
  you: { place: number; timeMs: number } | null;
};

/** The track of the day changes at midnight UTC for everybody. */
export function todaysTrack(now = new Date()) {
  return `daily-${now.toISOString().slice(0, 10)}`;
}

export function clock(timeMs: number) {
  const seconds = (timeMs % 60_000) / 1000;
  const minutes = Math.floor(timeMs / 60_000);
  return minutes
    ? `${minutes}:${seconds.toFixed(3).padStart(6, "0")}`
    : seconds.toFixed(3);
}
