import { DEFAULT_APP_MEMORY_MB } from "~/features/apps/apps";

// Ten small apps on one 4 GB server, for the "10 apps, one server" picture.
// Memory use is an example. The limit is Orbit's default per-app limit.
export const EXAMPLE_APPS = [
  { name: "combobulator", memoryMb: 212 },
  { name: "invoice-bot", memoryMb: 236 },
  { name: "quiz-night", memoryMb: 182 },
  { name: "recipe-box", memoryMb: 148 },
  { name: "field-notes", memoryMb: 131 },
  { name: "plant-water", memoryMb: 96 },
  { name: "tally", memoryMb: 88 },
  { name: "habit-log", memoryMb: 74 },
  { name: "guestbook", memoryMb: 64 },
  { name: "link-shrink", memoryMb: 58 },
] as const;

export const APP_MEMORY_LIMIT_MB = DEFAULT_APP_MEMORY_MB;
export const SERVER_MEMORY_MB = 4096;

export const APPS_MEMORY_MB = EXAMPLE_APPS.reduce(
  (sum, app) => sum + app.memoryMb,
  0,
);

// Places `count` apps evenly on a ring, as percentages of the ring box.
export function ringPositions(count: number, offsetDegrees = 0) {
  return Array.from({ length: count }, (_, index) => {
    const angle = ((index / count) * 360 + offsetDegrees) * (Math.PI / 180);
    return {
      left: `${(50 + 50 * Math.cos(angle)).toFixed(2)}%`,
      top: `${(50 + 50 * Math.sin(angle)).toFixed(2)}%`,
    };
  });
}
