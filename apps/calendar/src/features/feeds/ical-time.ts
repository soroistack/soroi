import { TZDate } from "@date-fns/tz";
import ICAL from "ical.js";
import { isValidTimeZone } from "~/features/views/days";

// ical.js searches forever for a day that never comes, like a daily rule for 30 February. That
// would stop the whole server on a feed, so a long search without a hit throws.
const MAX_MISSES = 100_000;
let misses = 0;
const iterator = ICAL.RecurIterator.prototype;
const isHit = iterator.check_contracting_rules;
iterator.check_contracting_rules = function () {
  const hit = isHit.call(this);
  misses = hit ? 0 : misses + 1;
  if (misses > MAX_MISSES) {
    misses = 0;
    throw new Error("A repeat rule never gives a day");
  }
  return hit;
};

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
