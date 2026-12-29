export const ITEM_KINDS = ["reply", "post"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

// "posting" comes before the agent sends anything, so a crash never posts the same text twice.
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
