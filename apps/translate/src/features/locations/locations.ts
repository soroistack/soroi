import { z } from "zod/v4";

export const MAX_PLACES_PER_KEY = 10;

export const stepsSchema = z
  .string()
  .trim()
  .max(2000, "Keep the steps under 2000 characters.");

// A page address without its hash. Only http and https pages count.
export function normalizePlaceUrl(raw: string) {
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.hash = "";
    return url.href;
  } catch {
    return null;
  }
}

// The in-page editor reads this hash, finds the key's text and opens its editor.
export function placeLink(url: string, key: string) {
  return `${url}#copydeck-key=${encodeURIComponent(key)}`;
}
