import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";

// The browser writes its time zone into this cookie before the app's own script runs.
// The server reads it, so pages show times in the visitor's zone. UTC on the very first visit.
export const TIME_ZONE_COOKIE = "soroi_tz";

export const timeZoneScript = `document.cookie="${TIME_ZONE_COOKIE}="+encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)+";path=/;max-age=31536000;samesite=lax"`;

export function isValidTimeZone(zone: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

function zoneFromCookie(header: string | null | undefined) {
  for (const part of (header ?? "").split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name !== TIME_ZONE_COOKIE) continue;
    try {
      const zone = decodeURIComponent(rest.join("="));
      return isValidTimeZone(zone) ? zone : null;
    } catch {
      return null;
    }
  }
  return null;
}

// Hydration keeps the server's answer. Later client navigations use the browser's own zone.
export const viewerTimeZone = createIsomorphicFn()
  .server(() => zoneFromCookie(getRequestHeaders().get("cookie")) ?? "UTC")
  .client(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
