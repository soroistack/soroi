// "just now", "5 min", "3 h", "4 d", "3 wk", then the date. Measured against the server's time of
// the query, so the server render and the browser agree. Old dates use UTC for the same reason.
export function ago(date: Date, now: Date) {
  const seconds = Math.max(0, (now.getTime() - date.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} d`;
  if (days < 35) return `${Math.floor(days / 7)} wk`;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year:
      date.getUTCFullYear() === now.getUTCFullYear() ? undefined : "numeric",
    timeZone: "UTC",
  });
}

// "5 min ago", "just now" or "on 12 Nov", for use inside a sentence.
export function agoPhrase(date: Date, now: Date) {
  const short = ago(date, now);
  if (short === "just now") return short;
  return /^\d+ (min|h|d|wk)$/.test(short) ? `${short} ago` : `on ${short}`;
}
