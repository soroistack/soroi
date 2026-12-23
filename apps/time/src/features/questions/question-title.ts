import { formatDay, formatRange, localDate } from "~/features/clock/zone";

// "Mari's entry on Mon 2 Nov" or "Your hours, 23 Nov to 29 Nov 2026". A null name means the viewer.
export function questionSubject(
  question: {
    entryId: string | null;
    startDate: string | null;
    endDate: string | null;
  },
  name: string | null,
  entryStartedAt: Date | null,
  timeZone: string,
) {
  const whose = name === null ? "Your" : `${name}'s`;
  if (question.startDate && question.endDate) {
    return `${whose} hours, ${formatRange(question.startDate, question.endDate)}`;
  }
  return entryStartedAt
    ? `${whose} entry on ${formatDay(localDate(entryStartedAt, timeZone))}`
    : `${whose} deleted entry`;
}
