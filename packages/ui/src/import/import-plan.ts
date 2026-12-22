export type SkippedItem = { name: string; reason: string };

// What an import will do, worked out before it writes anything.
export type ImportPlan = {
  // "12 new issues". Lines with 0 do not show.
  counts: { count: number; one: string; other: string }[];
  // One sentence each: what the person should know before the import.
  notes: string[];
  skipped: SkippedItem[];
  // How many items `run` writes. Nothing to write turns the button off.
  total: number;
  // Reports how many items are written so far. Returns what could not be written.
  run: (onProgress: (done: number) => void) => Promise<SkippedItem[]>;
};

export const plural = (count: number, one: string, other = `${one}s`) =>
  `${count} ${count === 1 ? one : other}`;
