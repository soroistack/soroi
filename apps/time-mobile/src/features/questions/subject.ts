import { clockOf, dayOf, formatDay } from "~/features/clock/clock";

/** "Entry of Mon 8 Dec, 09:30" or "Hours of 1 Dec to 7 Dec". */
export function questionSubject(question: {
  entryId: string | null;
  startDate: string | null;
  endDate: string | null;
  entryStartedAt?: string | null;
}) {
  if (question.entryId) {
    return question.entryStartedAt
      ? `Entry of ${formatDay(dayOf(question.entryStartedAt))}, ${clockOf(question.entryStartedAt)}`
      : "A deleted entry";
  }
  if (question.startDate && question.endDate) {
    return question.startDate === question.endDate
      ? `Hours of ${formatDay(question.startDate)}`
      : `Hours of ${formatDay(question.startDate)} to ${formatDay(question.endDate)}`;
  }
  return "Hours";
}
