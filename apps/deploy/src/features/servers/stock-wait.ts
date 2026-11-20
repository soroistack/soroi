import { z } from "zod/v4";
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
