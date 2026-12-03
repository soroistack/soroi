export const EVENT_KINDS = ["event", "birthday"] as const;

// A birthday is a whole-day event that comes back every year. Its title is the person's name.
export type EventKind = (typeof EVENT_KINDS)[number];

// The age a person turns on a birthday, or null when the birth year is not known.
export function ageOn(birthStart: Date, occurrenceStart: Date) {
  const age = occurrenceStart.getUTCFullYear() - birthStart.getUTCFullYear();
  return age > 0 ? age : null;
}
