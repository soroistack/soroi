const MAX_NAME_LENGTH = 40;

// "main-restore", then "main-restore-2" and so on, within the 40-character name limit.
export function restoreNameFor(name: string, taken: readonly string[]) {
  const used = new Set(taken);
  for (let index = 1; ; index += 1) {
    const suffix = index === 1 ? "-restore" : `-restore-${index}`;
    const base = name
      .slice(0, MAX_NAME_LENGTH - suffix.length)
      .replace(/-+$/, "");
    const candidate = `${base}${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
}

const momentFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
});

// "Oct 28, 14:05 UTC". The app clock shows UTC too.
export function formatMoment(time: number | string | Date) {
  return `${momentFormat.format(new Date(time))} UTC`;
}
