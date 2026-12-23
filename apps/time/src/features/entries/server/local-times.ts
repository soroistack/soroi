import { TRPCError } from "@trpc/server";
import { addDays, zonedTime } from "~/features/clock/zone";

// A form gives a day and two wall-clock times. An end before the start means the next day.
export function entryTimes(
  input: { date: string; start: string; end?: string | null },
  timeZone: string,
) {
  const startedAt = zonedTime(input.date, input.start, timeZone);
  if (!input.end) return { startedAt, endedAt: null };
  const endDate = input.end < input.start ? addDays(input.date, 1) : input.date;
  const endedAt = zonedTime(endDate, input.end, timeZone);
  if (endedAt < startedAt) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "The end is before the start.",
    });
  }
  return { startedAt, endedAt };
}
