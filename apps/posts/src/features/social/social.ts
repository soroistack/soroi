export const ITEM_STATUSES = [
  "waiting",
  "approved",
  "posting",
  "sent",
  "failed",
  "skipped",
] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export type RunStep = { at: string; text: string };
export type RunState = "running" | "done" | "failed" | "stopped";
