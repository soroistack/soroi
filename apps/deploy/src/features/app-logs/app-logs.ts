import { z } from "zod/v4";
import { APP_LOG_STREAMS } from "~/features/apps/host-protocol";

export const LOG_LEVELS = ["error", "warn", "info", "debug"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

// "warn" shows warnings and errors.
export const LEVEL_FILTERS = ["all", "warn", "error"] as const;
export type LevelFilter = (typeof LEVEL_FILTERS)[number];

export const RETENTION_DAYS = 7;
// The newest lines per app that Dokkr keeps, so one noisy app cannot fill Dokkr's database.
export const MAX_LINES_PER_APP = 200_000;
// Long lines (up to 4,000 characters) would let the line cap alone reach about 800 MB per app.
export const MAX_BYTES_PER_APP = 50 * 1024 * 1024;
export const LOGS_PAGE_SIZE = 200;
export const MAX_EXPORT_LINES = 20_000;

export const logFiltersSchema = z.object({
  q: z.string().trim().max(200).optional(),
  level: z.enum(LEVEL_FILTERS).optional(),
  stream: z.enum(APP_LOG_STREAMS).optional(),
});
export type LogFilters = z.infer<typeof logFiltersSchema>;

export const logPageInput = logFiltersSchema.extend({
  appId: z.uuid(),
  // The oldest line ID of the page before. Pages go back in time.
  cursor: z.number().int().positive().nullish(),
  limit: z.number().int().min(1).max(500).default(LOGS_PAGE_SIZE),
});

export const logTailInput = logFiltersSchema.extend({
  appId: z.uuid(),
  // The newest line ID the page already shows.
  after: z.number().int().min(0),
  lastEventId: z.string().nullish(),
});

export const logExportInput = logFiltersSchema.extend({ appId: z.uuid() });
