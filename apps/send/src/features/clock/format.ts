/** "22 Dec, 05:31" in the person's zone from the session, the same on the server and in the browser. */
export function momentLabel(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
