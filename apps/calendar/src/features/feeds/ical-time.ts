import type ICAL from "ical.js";
import { TZDate } from "@date-fns/tz";
import { isValidTimeZone } from "~/features/views/days";

// Whole days go to UTC midnight. A time in a zone the file describes (VTIMEZONE) converts with
// it. Many files name an IANA zone without describing it; ical.js then sees a floating time,
// so the zone comes from the TZID parameter. A time without any zone counts in `floatingZone`.
export function instant(
  time: ICAL.Time,
  tzid: string | null,
  floatingZone = "UTC",
): Date {
  if (time.isDate)
    return new Date(Date.UTC(time.year, time.month - 1, time.day));
  const zone = time.zone?.tzid;
  if (zone && zone !== "floating") return time.toJSDate();
  const named = tzid && isValidTimeZone(tzid) ? tzid : floatingZone;
  return new Date(
    new TZDate(
      time.year,
      time.month - 1,
      time.day,
      time.hour,
      time.minute,
      time.second,
      named,
    ).getTime(),
  );
}
