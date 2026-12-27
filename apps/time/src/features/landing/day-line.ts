import type { ProjectColor } from "~/features/projects/project-colors";

// Work on the line of the day. Times are minutes after midnight.
export type DayWork = { from: number; to: number; color: ProjectColor };

export const DAY = { from: 8, to: 17 };

// How far along the line a time is, for CSS.
export const along = (minutes: number) =>
  `${((minutes / 60 - DAY.from) / (DAY.to - DAY.from)) * 100}%`;

export const minutesOf = (time: string) => {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

const work = (from: string, to: string, color: ProjectColor): DayWork => ({
  from: minutesOf(from),
  to: minutesOf(to),
  color,
});

export const morning = [
  work("08:15", "09:00", "orange"),
  work("09:10", "10:15", "green"),
];

export const wholeDay = [
  ...morning,
  work("10:25", "12:55", "teal"),
  work("13:45", "15:05", "pink"),
  work("15:15", "16:40", "teal"),
];
