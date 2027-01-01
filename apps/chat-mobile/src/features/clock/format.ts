// Times show in the phone's own zone. Built by hand: Intl formatters are slow to make for every row.

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const two = (value: number) => String(value).padStart(2, "0");

export function timeLabel(iso: string) {
  const date = new Date(iso);
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
}

export function dayKey(value: string | Date) {
  const date = new Date(value);
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** "Today", "Yesterday", "Monday 7 December", with the year when it is another one. */
export function dayLabel(iso: string, now = new Date()) {
  const key = dayKey(iso);
  if (key === dayKey(now)) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (key === dayKey(yesterday)) return "Yesterday";
  const date = new Date(iso);
  const day = `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear()
    ? day
    : `${day} ${date.getFullYear()}`;
}

/** "14:05" today, "Yesterday", else "7 Dec". For lists. */
export function shortStamp(iso: string, now = new Date()) {
  const label = dayLabel(iso, now);
  if (label === "Today") return timeLabel(iso);
  if (label === "Yesterday") return label;
  const date = new Date(iso);
  return `${date.getDate()} ${MONTHS[date.getMonth()]!.slice(0, 3)}`;
}
