// The browser stores its time zone in this cookie, so the server knows which day "today" is.
export const TIME_ZONE_COOKIE = "tz";

export function isValidTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
