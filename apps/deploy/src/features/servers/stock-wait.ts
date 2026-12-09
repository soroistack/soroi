import { z } from "zod/v4";
import type { Format } from "~/features/i18n/format";
import type { MessageKey } from "~/features/i18n/messages";
import type { Translate } from "~/features/i18n/translator";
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

export const STOCK_WAIT_STATUS_KEYS: Record<StockWaitStatus, MessageKey> = {
  waiting: "servers.stockStatus.waiting",
  launching: "servers.stockStatus.launching",
  stopping: "servers.stockStatus.stopping",
  resizing: "servers.stockStatus.resizing",
  starting: "servers.stockStatus.starting",
  done: "servers.stockStatus.done",
  failed: "servers.stockStatus.failed",
  cancelled: "servers.stockStatus.cancelled",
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

function spell(t: Translate, minutes: number) {
  if (minutes < 2) return t("servers.stock.briefly");
  if (minutes < 60)
    return t("servers.stock.forMinutes", { minutes });
  return t("servers.stock.forHours", {
    hours: Math.round(minutes / 60),
  });
}

// Dokkr samples stock every STOCK_CHECK_MINUTES, so a shorter spell reads as "briefly".
export function lastInStockLabel(
  t: Translate,
  format: Format,
  entry: {
    at: Date | null;
    forMinutes: number | null;
    trackedSince: Date | null;
  },
  now: Date,
) {
  if (entry.at) {
    const ago = format.ago(entry.at, now);
    return entry.forMinutes === null
      ? t("servers.stock.lastInStock", { ago })
      : t("servers.stock.lastInStockFor", {
          ago,
          spell: spell(t, entry.forMinutes),
        });
  }
  if (entry.trackedSince) {
    const day = format.date(entry.trackedSince, {
      day: "numeric",
      month: "short",
    });
    return t("servers.stock.notSeenSince", {
      day,
    });
  }
  return t("servers.stock.noHistory");
}
