export const EVENT_KINDS = ["event", "birthday"] as const;

// A birthday is a whole-day event that comes back every year. Its title is the person's name.
export type EventKind = (typeof EVENT_KINDS)[number];

// The stored year of a birthday whose year of birth is not known. A leap year, so 29 February fits.
export const BIRTHDAY_BASE_YEAR = 2000;

// The age a person turns on a birthday, or null when the year of birth is not known.
export function ageOn(
  birthStart: Date,
  occurrenceStart: Date,
  birthYearKnown: boolean,
) {
  if (!birthYearKnown) return null;
  const age = occurrenceStart.getUTCFullYear() - birthStart.getUTCFullYear();
  return age > 0 ? age : null;
}
