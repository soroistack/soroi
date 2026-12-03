import { format } from "date-fns";
import { wallDate } from "~/features/media/dates";

// "Jul 2025", "12 to 16 Jul 2025" or "Dec 2024 to Jan 2025".
export function albumDatesLabel(first: string | null, last: string | null) {
  if (!first || !last) return null;
  const from = wallDate(`${first} 00:00:00`);
  const to = wallDate(`${last} 00:00:00`);
  if (first === last) return format(from, "d MMM yyyy");
  if (first.slice(0, 7) === last.slice(0, 7))
    return `${format(from, "d")} to ${format(to, "d MMM yyyy")}`;
  if (first.slice(0, 4) === last.slice(0, 4))
    return `${format(from, "MMM")} to ${format(to, "MMM yyyy")}`;
  return `${format(from, "MMM yyyy")} to ${format(to, "MMM yyyy")}`;
}
