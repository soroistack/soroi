const DAY = 24 * 60 * 60 * 1000;

/** A short time for the page list: "Now", "14 min", "09:41", "Yesterday", "Mon", "3 Nov", "3 Nov 2025". */
export function when(iso: string, now = new Date()) {
  const date = new Date(iso);
  const diff = now.getTime() - date.getTime();
  if (diff < 60_000) return "Now";
  if (diff < 60 * 60_000) return `${Math.floor(diff / 60_000)} min`;
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const pad = (n: number) => String(n).padStart(2, "0");
  if (date.getTime() >= startOfToday)
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (date.getTime() >= startOfToday - DAY) return "Yesterday";
  if (date.getTime() >= startOfToday - 6 * DAY)
    return date.toLocaleDateString("en-GB", { weekday: "short" });
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}
