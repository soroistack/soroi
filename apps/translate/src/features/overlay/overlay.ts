export const OVERLAY_GRANT_HOURS = 12;

// "https://staging.shop.ee/some/page" → "https://staging.shop.ee". Null for anything that is not http(s).
export function normalizeOrigin(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}
