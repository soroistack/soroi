export const TIME_ZONE_COOKIE = "soroi_tz";

export const timeZoneScript = `{const c="${TIME_ZONE_COOKIE}="+encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone),had=document.cookie.includes(c);document.cookie=c+";path=/;max-age=31536000;samesite=lax";if(!had&&document.cookie.includes(c))location.reload()}`;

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
