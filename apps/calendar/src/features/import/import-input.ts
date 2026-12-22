import { z } from "zod/v4";
import {
  MAX_REPEAT_COUNT,
  MAX_REPEAT_EVERY,
  REPEATS,
} from "~/features/events/repeat";
import { isDayKey } from "~/features/views/days";

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_IMPORTED_EVENTS = 20_000;
export const IMPORT_BATCH = 200;
export const TITLE_MAX = 200;
export const LOCATION_MAX = 200;
export const NOTES_MAX = 5_000;
export const IMPORT_ID_MAX = 600;

const importId = z.string().min(1).max(IMPORT_ID_MAX);

export const importedEvent = z.object({
  importId,
  title: z.string().min(1).max(TITLE_MAX),
  startsAt: z.date(),
  endsAt: z.date(),
  allDay: z.boolean(),
  repeat: z.enum(REPEATS),
  repeatUntil: z.string().refine(isDayKey, "Not a date.").nullable(),
  repeatEvery: z.number().int().min(1).max(MAX_REPEAT_EVERY),
  repeatWeekdays: z.array(z.number().int().min(1).max(7)).max(7),
  repeatCount: z.number().int().min(1).max(MAX_REPEAT_COUNT).nullable(),
  location: z.string().max(LOCATION_MAX),
  notes: z.string().max(NOTES_MAX),
});

export type ImportedEvent = z.infer<typeof importedEvent>;

export const knownEventsInput = z.object({
  calendarId: z.uuid(),
  // The id of every event, and the id of the series it came from.
  importIds: z.array(importId).max(2 * MAX_IMPORTED_EVENTS),
});

export const runImportInput = z.object({
  calendarId: z.uuid(),
  events: z.array(importedEvent).min(1).max(IMPORT_BATCH),
});
