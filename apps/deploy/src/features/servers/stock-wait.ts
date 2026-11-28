import { z } from "zod/v4";
import { timeAgo } from "~/features/databases/database-status";
import { LOCATION_CODES } from "~/features/locations/locations";
import {
  createServerInput,
  resizeServerInput,
} from "~/features/servers/servers";

export const STOCK_CHECK_MINUTES = 2;

export const STOCK_WAIT_OPERATIONS = [
  "server.create",
  "server.resize",
] as const;

// launching, stopping, resizing and starting are steps the queue job is in the middle of.
export const STOCK_WAIT_STATUSES = [
  "waiting",
  "launching",
  "stopping",
  "resizing",
  "starting",
  "done",
  "failed",
  "cancelled",
] as const;

export type StockWaitOperation = (typeof STOCK_WAIT_OPERATIONS)[number];
export type StockWaitStatus = (typeof STOCK_WAIT_STATUSES)[number];

export const ACTIVE_STOCK_WAIT_STATUSES: readonly StockWaitStatus[] = [
  "waiting",
  "launching",
  "stopping",
  "resizing",
  "starting",
];

export const STOCK_WAIT_STATUS_LABELS: Record<StockWaitStatus, string> = {
  waiting: "Waiting for stock",
  launching: "Launching",
  stopping: "Shutting down",
  resizing: "Resizing",
  starting: "Starting",
  done: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
};

export const queueForStockInput = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("server.create"), input: createServerInput }),
  z.object({ operation: z.literal("server.resize"), input: resizeServerInput }),
]);

export const stockWaitIdInput = z.object({ id: z.uuid() });

export const stockHistoryInput = z.object({
  serverType: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{1,40}$/),
  // A string, because stock wait rows carry the location as plain text.
  location: z
    .string()
    .refine((code) => LOCATION_CODES.some((known) => known === code), {
      message: "Unknown location.",
    }),
});

function spell(minutes: number) {
  if (minutes < 2) return "briefly";
  if (minutes < 60) return `for ${minutes} min`;
  return `for ${Math.round(minutes / 60)} h`;
}

// Dokkr samples stock every STOCK_CHECK_MINUTES, so a shorter spell reads as "briefly".
export function lastInStockLabel(
  entry: {
    at: Date | null;
    forMinutes: number | null;
    trackedSince: Date | null;
  },
  now: Date,
) {
  if (entry.at) {
    const length =
      entry.forMinutes === null ? "" : `, ${spell(entry.forMinutes)}`;
    return `Last in stock ${timeAgo(entry.at, now)}${length}`;
  }
  if (entry.trackedSince) {
    const day = entry.trackedSince.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
    return `Not seen in stock since ${day}`;
  }
  return "No stock history yet";
}
