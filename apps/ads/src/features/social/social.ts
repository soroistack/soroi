export const ITEM_KINDS = ["reply", "post"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const ITEM_STATUSES = ["waiting", "sent", "skipped"] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export type RunStep = { at: string; text: string };
export type RunState = "running" | "done" | "failed" | "stopped";
