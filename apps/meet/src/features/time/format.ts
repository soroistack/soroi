import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";

// date-fns, not Intl: the server and the browser must print the same text, or hydration fails.

export function dateTime(date: Date, zone: string) {
  const local = new TZDate(date, zone);
  const sameYear =
    local.getFullYear() === new TZDate(Date.now(), zone).getFullYear();
  return format(local, sameYear ? "d MMM, HH:mm" : "d MMM yyyy, HH:mm");
}

export function clock(date: Date, zone: string) {
  return format(new TZDate(date, zone), "HH:mm");
}

export function shortDate(date: Date, zone: string) {
  return format(new TZDate(date, zone), "d MMM");
}

export function longDate(date: Date, zone: string) {
  return format(new TZDate(date, zone), "d MMMM yyyy");
}

// A UTC day key as "8 Dec 2026".
export function dayLabel(day: string) {
  return format(new TZDate(`${day}T00:00:00Z`, "UTC"), "d MMM yyyy");
}

// A short zone name after times, so a visitor knows how to read them.
export function zoneLabel(zone: string) {
  return zone === "UTC" ? "UTC" : format(new TZDate(Date.now(), zone), "zzz");
}

// The value of a datetime-local field in the viewer's zone, and back.
export function toLocalInput(date: Date, zone: string) {
  return format(new TZDate(date, zone), "yyyy-MM-dd'T'HH:mm");
}

export function fromLocalInput(value: string, zone: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!match) return null;
  const [, y, m, d, h, min] = match.map(Number) as number[];
  return new Date(new TZDate(y!, m! - 1, d!, h!, min!, zone).getTime());
}

export function duration(from: Date, to: Date) {
  const minutes = Math.max(
    1,
    Math.round((to.getTime() - from.getTime()) / 60_000),
  );
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours < 48) return rest ? `${hours} h ${rest} min` : `${hours} h`;
  return `${Math.round(hours / 24)} days`;
}

// "Thu 10 Dec", with the year when it is not this year.
export function dayName(date: Date, zone: string) {
  const local = new TZDate(date, zone);
  const sameYear =
    local.getFullYear() === new TZDate(Date.now(), zone).getFullYear();
  return format(local, sameYear ? "EEE d MMM" : "EEE d MMM yyyy");
}
