const regions = new Intl.DisplayNames("en", { type: "region" });

export function countryName(code: string) {
  if (!code) return "Unknown";
  try {
    return regions.of(code) ?? code;
  } catch {
    return code;
  }
}
