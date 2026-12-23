// The browser writes its time zone into this cookie before the app's own script runs.
// The server reads it, so the first page already shows the person's own days.
export const TIME_ZONE_COOKIE = "soroi_tz";

export const timeZoneScript = `document.cookie="${TIME_ZONE_COOKIE}="+encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)+";path=/;max-age=31536000;samesite=lax"`;

export function timeZoneFromCookie(header: string | null | undefined) {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === TIME_ZONE_COOKIE) {
      try {
        return decodeURIComponent(rest.join("="));
      } catch {
        return null;
      }
    }
  }
  return null;
}
